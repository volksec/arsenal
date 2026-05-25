"""
Cleanup manager for PentestArsenal Backend.
Uses APScheduler to periodically remove old screenshots, logs, and
truncate completed_jobs.json.
"""
from __future__ import annotations

import json
import logging
import os
import time
from datetime import datetime, timezone
from typing import Optional

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger

from config import settings

logger = logging.getLogger(__name__)


class CleanupManager:
    def __init__(self) -> None:
        self._scheduler: Optional[BackgroundScheduler] = None

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    def start(self) -> None:
        if not settings.CLEANUP_ENABLED:
            logger.info("Cleanup is disabled via config")
            return

        self._scheduler = BackgroundScheduler(daemon=True)
        self._scheduler.add_job(
            self._run_all,
            trigger=IntervalTrigger(hours=settings.CLEANUP_INTERVAL_HOURS),
            id="cleanup_job",
            replace_existing=True,
            next_run_time=None,  # Don't run immediately on startup
        )
        self._scheduler.start()
        logger.info(
            "CleanupManager started (interval=%dh)", settings.CLEANUP_INTERVAL_HOURS
        )

    def stop(self) -> None:
        if self._scheduler and self._scheduler.running:
            self._scheduler.shutdown(wait=False)
            logger.info("CleanupManager stopped")

    def run_now(self) -> dict:
        """Trigger cleanup immediately and return a summary."""
        return self._run_all()

    # ------------------------------------------------------------------
    # Cleanup tasks
    # ------------------------------------------------------------------

    def _run_all(self) -> dict:
        summary: dict = {}
        try:
            summary["screenshots"] = self.cleanup_screenshots(settings.RETENTION_DAYS_SCREENSHOTS)
        except Exception as exc:
            logger.error("Screenshot cleanup failed: %s", exc)
            summary["screenshots"] = {"error": str(exc)}

        try:
            summary["logs"] = self.cleanup_logs(settings.RETENTION_DAYS_LOGS)
        except Exception as exc:
            logger.error("Log cleanup failed: %s", exc)
            summary["logs"] = {"error": str(exc)}

        try:
            summary["state"] = self.cleanup_state()
        except Exception as exc:
            logger.error("State cleanup failed: %s", exc)
            summary["state"] = {"error": str(exc)}

        logger.info("Cleanup complete: %s", summary)
        return summary

    def cleanup_screenshots(self, retention_days: int) -> dict:
        """Delete screenshot files older than *retention_days* days."""
        cutoff = time.time() - retention_days * 86400
        removed = 0
        errors = 0

        data_dir = settings.DATA_DIR
        if not os.path.isdir(data_dir):
            return {"removed": 0}

        for root, dirs, files in os.walk(data_dir):
            # Only process 'screenshots' subdirectories
            if os.path.basename(root) != "screenshots":
                continue
            for fname in files:
                if not fname.lower().endswith((".png", ".jpg", ".jpeg", ".gif", ".webp")):
                    continue
                fpath = os.path.join(root, fname)
                try:
                    if os.path.getmtime(fpath) < cutoff:
                        os.remove(fpath)
                        removed += 1
                except OSError as exc:
                    logger.debug("Could not remove screenshot %s: %s", fpath, exc)
                    errors += 1

        logger.info(
            "Screenshot cleanup: removed=%d errors=%d (retention=%dd)",
            removed, errors, retention_days,
        )
        return {"removed": removed, "errors": errors}

    def cleanup_logs(self, retention_days: int) -> dict:
        """Delete .log and .txt files in the data dir older than *retention_days* days."""
        cutoff = time.time() - retention_days * 86400
        removed = 0
        errors = 0
        kept = 0

        data_dir = settings.DATA_DIR
        if not os.path.isdir(data_dir):
            return {"removed": 0}

        # Protect these important data files from log cleanup
        protected_names = {
            "users.json",
            "state.json",
            "completed_jobs.json",
            "monitors.json",
            ".secret_key",
            "subdomains.txt",
            "resolved.txt",
            "httpx.txt",
            "nuclei.txt",
            "nuclei.json",
        }

        for root, dirs, files in os.walk(data_dir):
            for fname in files:
                if fname in protected_names:
                    continue
                if not fname.endswith((".log", ".txt")):
                    continue
                fpath = os.path.join(root, fname)
                try:
                    if os.path.getmtime(fpath) < cutoff:
                        os.remove(fpath)
                        removed += 1
                    else:
                        kept += 1
                except OSError as exc:
                    logger.debug("Could not remove log %s: %s", fpath, exc)
                    errors += 1

        logger.info(
            "Log cleanup: removed=%d kept=%d errors=%d (retention=%dd)",
            removed, kept, errors, retention_days,
        )
        return {"removed": removed, "kept": kept, "errors": errors}

    def cleanup_state(self) -> dict:
        """Truncate completed_jobs.json to the last 100 entries."""
        path = os.path.join(settings.DATA_DIR, "completed_jobs.json")
        if not os.path.exists(path):
            return {"truncated": False, "entries": 0}

        try:
            with open(path, "r", encoding="utf-8") as f:
                entries = json.load(f)
        except (json.JSONDecodeError, OSError) as exc:
            logger.warning("cleanup_state: could not read %s: %s", path, exc)
            return {"truncated": False, "error": str(exc)}

        original_count = len(entries)
        if original_count > 100:
            entries = entries[-100:]
            try:
                with open(path, "w", encoding="utf-8") as f:
                    json.dump(entries, f, indent=2)
                logger.info(
                    "State cleanup: truncated completed_jobs.json from %d to %d entries",
                    original_count, len(entries),
                )
                return {"truncated": True, "removed": original_count - len(entries), "entries": len(entries)}
            except OSError as exc:
                logger.error("cleanup_state: failed to write: %s", exc)
                return {"truncated": False, "error": str(exc)}

        return {"truncated": False, "entries": original_count}


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

cleanup_manager = CleanupManager()
