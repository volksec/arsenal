"""
Monitor manager for PentestArsenal Backend.
Periodically fetches URLs and detects new entries, triggering new recon jobs.
"""
from __future__ import annotations

import asyncio
import ipaddress
import json
import logging
import os
import re
import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Optional
from urllib.parse import urlparse

import aiohttp

from config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Monitor config dataclass
# ---------------------------------------------------------------------------


@dataclass
class MonitorConfig:
    id: str
    name: str
    url: str
    interval_minutes: int = 60
    last_checked: Optional[str] = None
    last_count: int = 0
    active: bool = True
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    last_new_entries: list[str] = field(default_factory=list)


def _monitors_path() -> str:
    return os.path.join(settings.DATA_DIR, "monitors.json")


# ---------------------------------------------------------------------------
# MonitorManager
# ---------------------------------------------------------------------------


class MonitorManager:
    def __init__(self) -> None:
        self._monitors: dict[str, MonitorConfig] = {}
        self._tasks: dict[str, asyncio.Task] = {}
        self._running = False

    # ------------------------------------------------------------------
    # Persistence
    # ------------------------------------------------------------------

    def _load(self) -> None:
        path = _monitors_path()
        if not os.path.exists(path):
            return
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            for d in data:
                mc = MonitorConfig(**d)
                self._monitors[mc.id] = mc
            logger.info("Loaded %d monitors", len(self._monitors))
        except Exception as exc:
            logger.error("Failed to load monitors.json: %s", exc)

    def _save(self) -> None:
        os.makedirs(settings.DATA_DIR, exist_ok=True)
        path = _monitors_path()
        try:
            data = [asdict(m) for m in self._monitors.values()]
            with open(path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as exc:
            logger.error("Failed to save monitors.json: %s", exc)

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def start(self) -> None:
        self._running = True
        self._load()
        for monitor in self._monitors.values():
            if monitor.active:
                self._schedule(monitor)
        logger.info("MonitorManager started")

    async def stop(self) -> None:
        self._running = False
        for task in self._tasks.values():
            task.cancel()
        self._tasks.clear()

    def add_monitor(self, name: str, url: str, interval_minutes: int = 60) -> MonitorConfig:
        mc = MonitorConfig(
            id=str(uuid.uuid4()),
            name=name,
            url=url,
            interval_minutes=max(1, interval_minutes),
        )
        self._monitors[mc.id] = mc
        self._save()
        if self._running and mc.active:
            self._schedule(mc)
        return mc

    def remove_monitor(self, monitor_id: str) -> bool:
        mc = self._monitors.pop(monitor_id, None)
        if mc is None:
            return False
        task = self._tasks.pop(monitor_id, None)
        if task:
            task.cancel()
        self._save()
        return True

    def list_monitors(self) -> list[MonitorConfig]:
        return list(self._monitors.values())

    def get_status(self, monitor_id: str) -> Optional[MonitorConfig]:
        return self._monitors.get(monitor_id)

    # ------------------------------------------------------------------
    # Scheduling / polling
    # ------------------------------------------------------------------

    def _schedule(self, monitor: MonitorConfig) -> None:
        if monitor.id in self._tasks:
            self._tasks[monitor.id].cancel()
        task = asyncio.create_task(self._poll_loop(monitor))
        self._tasks[monitor.id] = task

    async def _poll_loop(self, monitor: MonitorConfig) -> None:
        while self._running:
            await self._check_monitor(monitor)
            interval_secs = monitor.interval_minutes * 60
            await asyncio.sleep(interval_secs)

    @staticmethod
    def _is_ssrf_safe(url: str) -> bool:
        """Reject URLs pointing to private/loopback/link-local ranges (SSRF prevention)."""
        try:
            parsed = urlparse(url)
            host = parsed.hostname or ""
            if not host:
                return False
            # Block localhost aliases
            if host in ("localhost", "0.0.0.0"):
                return False
            try:
                addr = ipaddress.ip_address(host)
                if addr.is_private or addr.is_loopback or addr.is_link_local or addr.is_reserved:
                    return False
            except ValueError:
                pass  # hostname — DNS resolution will happen at fetch time, not here
            return True
        except Exception:
            return False

    async def _check_monitor(self, monitor: MonitorConfig) -> None:
        logger.debug("Checking monitor %s: %s", monitor.id, monitor.url)
        if not self._is_ssrf_safe(monitor.url):
            logger.warning("Monitor %s blocked: URL points to private/reserved address", monitor.id)
            return
        try:
            timeout = aiohttp.ClientTimeout(total=30)
            async with aiohttp.ClientSession(timeout=timeout) as session:
                async with session.get(monitor.url, ssl=True) as resp:
                    text = await resp.text()
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("Monitor %s fetch failed: %s", monitor.id, exc)
            monitor.last_checked = datetime.now(timezone.utc).isoformat()
            self._save()
            return

        # Parse entries: split by newlines, filter non-empty
        entries = [line.strip() for line in text.splitlines() if line.strip()]

        # Detect new entries by comparing against last snapshot stored in last_new_entries
        # We use last_count as a simple heuristic, but also store seen set
        prev_count = monitor.last_count
        new_entries = entries[prev_count:]  # Assume monotonically growing list

        if new_entries:
            logger.info(
                "Monitor %s (%s) detected %d new entries",
                monitor.id,
                monitor.name,
                len(new_entries),
            )
            monitor.last_new_entries = new_entries[:50]  # Keep last 50 new entries

            # Submit new jobs for each new target
            await self._submit_jobs_for(new_entries)

        monitor.last_count = len(entries)
        monitor.last_checked = datetime.now(timezone.utc).isoformat()
        self._save()

    async def _submit_jobs_for(self, targets: list[str]) -> None:
        """Submit a recon job for each new target discovered via monitor."""
        try:
            from jobs import job_manager, Job
        except ImportError:
            logger.error("Cannot import job_manager for monitor submission")
            return

        for target in targets[:20]:  # Limit burst
            target = target.strip()
            if not target:
                continue
            job = Job(
                id=f"job_{uuid.uuid4().hex[:8]}",
                target=target,
                status="queued",
                created_at=datetime.now(timezone.utc).isoformat(),
                config={
                    "steps": ["subdomain_enum", "dns_probe", "http_probe", "vuln_scan_nuclei"],
                    "options": {},
                },
                created_by="monitor",
            )
            try:
                await job_manager.submit(job)
                logger.info("Monitor submitted job %s for target %s", job.id, target)
            except Exception as exc:
                logger.error("Failed to submit monitor job for %s: %s", target, exc)


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

monitor_manager = MonitorManager()
