"""
Job management for PentestArsenal Backend.
Handles queueing, concurrency, pause/resume/cancel, and state persistence.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
from dataclasses import dataclass, field, asdict
from datetime import datetime, timezone
from typing import Any, Callable, Coroutine, Optional

from config import settings

logger = logging.getLogger(__name__)

# Lazy import to avoid circular dependency; set by main.py after startup
_broadcast_fn: Optional[Callable] = None


def set_broadcast_fn(fn: Callable) -> None:
    global _broadcast_fn
    _broadcast_fn = fn


async def broadcast_job_update(job: "Job") -> None:
    if _broadcast_fn is not None:
        try:
            await _broadcast_fn({"type": "job_update", "job": job_to_dict(job)})
        except Exception as exc:
            logger.debug("broadcast_job_update failed: %s", exc)


# ---------------------------------------------------------------------------
# Job dataclass
# ---------------------------------------------------------------------------


@dataclass
class Job:
    id: str
    target: str
    status: str  # queued|running|paused|completed|failed|cancelled
    created_at: str
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    progress: int = 0
    current_step: str = ""
    config: dict = field(default_factory=dict)
    results: dict = field(default_factory=dict)
    logs: list = field(default_factory=list)
    created_by: str = ""
    error: str = ""


def job_to_dict(job: Job) -> dict:
    return asdict(job)


def job_from_dict(d: dict) -> Job:
    return Job(
        id=d["id"],
        target=d["target"],
        status=d["status"],
        created_at=d["created_at"],
        started_at=d.get("started_at"),
        completed_at=d.get("completed_at"),
        progress=d.get("progress", 0),
        current_step=d.get("current_step", ""),
        config=d.get("config", {}),
        results=d.get("results", {}),
        logs=d.get("logs", []),
        created_by=d.get("created_by", ""),
        error=d.get("error", ""),
    )


# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------


def _state_path() -> str:
    return os.path.join(settings.DATA_DIR, "state.json")


def _completed_path() -> str:
    return os.path.join(settings.DATA_DIR, "completed_jobs.json")


# ---------------------------------------------------------------------------
# JobManager
# ---------------------------------------------------------------------------


class JobManager:
    def __init__(self) -> None:
        self._jobs: dict[str, Job] = {}
        self._queue: asyncio.Queue[str] = asyncio.Queue()
        self._semaphore: Optional[asyncio.Semaphore] = None
        self._pause_events: dict[str, asyncio.Event] = {}
        self._cancel_flags: dict[str, bool] = {}
        self._workers: list[asyncio.Task] = []

    # ------------------------------------------------------------------
    # Startup / shutdown
    # ------------------------------------------------------------------

    async def start(self) -> None:
        """Initialize semaphore, load persisted state, start worker tasks."""
        self._semaphore = asyncio.Semaphore(settings.MAX_WORKERS)
        self._load_state()

        for job in list(self._jobs.values()):
            if job.status == "running":
                # Mark interrupted jobs as queued so they are retried
                job.status = "queued"
                logger.info("Re-queuing interrupted job %s", job.id)

        self._save_state()

        # Re-enqueue queued jobs
        for job in self._jobs.values():
            if job.status == "queued":
                self._pause_events[job.id] = asyncio.Event()
                self._pause_events[job.id].set()
                self._cancel_flags[job.id] = False
                await self._queue.put(job.id)

        num_workers = settings.MAX_WORKERS + 1  # slight over-provision
        for _ in range(num_workers):
            task = asyncio.create_task(self._worker())
            self._workers.append(task)

        logger.info("JobManager started with %d workers", num_workers)

    def _load_state(self) -> None:
        path = _state_path()
        if not os.path.exists(path):
            return
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            for d in data:
                job = job_from_dict(d)
                self._jobs[job.id] = job
            logger.info("Loaded %d jobs from state.json", len(self._jobs))
        except Exception as exc:
            logger.error("Failed to load state.json: %s", exc)

    def _save_state(self) -> None:
        os.makedirs(settings.DATA_DIR, exist_ok=True)
        path = _state_path()
        try:
            data = [job_to_dict(j) for j in self._jobs.values()]
            with open(path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as exc:
            logger.error("Failed to save state.json: %s", exc)

    def _append_completed(self, job: Job) -> None:
        """Append a finished job to completed_jobs.json, keeping last 100."""
        os.makedirs(settings.DATA_DIR, exist_ok=True)
        path = _completed_path()
        entries: list[dict] = []
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    entries = json.load(f)
            except Exception:
                entries = []

        entries.append(job_to_dict(job))
        # Keep last 100
        if len(entries) > 100:
            entries = entries[-100:]

        try:
            with open(path, "w", encoding="utf-8") as f:
                json.dump(entries, f, indent=2)
        except Exception as exc:
            logger.error("Failed to write completed_jobs.json: %s", exc)

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def submit(self, job: Job) -> None:
        self._jobs[job.id] = job
        self._pause_events[job.id] = asyncio.Event()
        self._pause_events[job.id].set()  # Not paused initially
        self._cancel_flags[job.id] = False
        self._save_state()
        await self._queue.put(job.id)
        logger.info("Job %s submitted for target %s", job.id, job.target)

    async def pause(self, job_id: str) -> None:
        job = self._jobs.get(job_id)
        if job is None:
            raise KeyError(f"Job {job_id} not found")
        if job.status not in ("running", "queued"):
            raise ValueError(f"Job {job_id} cannot be paused (status={job.status})")
        event = self._pause_events.get(job_id)
        if event:
            event.clear()
        job.status = "paused"
        self._save_state()
        await broadcast_job_update(job)
        logger.info("Job %s paused", job_id)

    async def resume(self, job_id: str) -> None:
        job = self._jobs.get(job_id)
        if job is None:
            raise KeyError(f"Job {job_id} not found")
        if job.status != "paused":
            raise ValueError(f"Job {job_id} is not paused (status={job.status})")
        event = self._pause_events.get(job_id)
        if event:
            event.set()
        job.status = "running"
        self._save_state()
        await broadcast_job_update(job)
        logger.info("Job %s resumed", job_id)

    async def cancel(self, job_id: str) -> None:
        job = self._jobs.get(job_id)
        if job is None:
            raise KeyError(f"Job {job_id} not found")
        self._cancel_flags[job_id] = True
        # Unblock pause so the worker loop can exit
        event = self._pause_events.get(job_id)
        if event:
            event.set()
        if job.status in ("queued", "paused"):
            job.status = "cancelled"
            job.completed_at = datetime.now(timezone.utc).isoformat()
            self._jobs.pop(job_id, None)
            self._save_state()
            self._append_completed(job)
        await broadcast_job_update(job)
        logger.info("Job %s cancel requested", job_id)

    def get_job(self, job_id: str) -> Optional[Job]:
        return self._jobs.get(job_id)

    def list_jobs(self) -> list[Job]:
        """Return active + queued jobs."""
        return list(self._jobs.values())

    def list_completed(self) -> list[dict]:
        """Read from completed_jobs.json."""
        path = _completed_path()
        if not os.path.exists(path):
            return []
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as exc:
            logger.error("Failed to read completed_jobs.json: %s", exc)
            return []

    def delete_completed(self, job_ids: list[str]) -> int:
        """Remove jobs by ID from completed_jobs.json. Empty list = clear all."""
        path = _completed_path()
        if not os.path.exists(path):
            return 0
        try:
            with open(path, "r", encoding="utf-8") as f:
                jobs = json.load(f)
            original = len(jobs)
            if job_ids:
                keep = set(job_ids)
                jobs = [j for j in jobs if j.get("id") not in keep]
            else:
                jobs = []
            with open(path, "w", encoding="utf-8") as f:
                json.dump(jobs, f, indent=2)
            return original - len(jobs)
        except Exception as exc:
            logger.error("Failed to delete from completed_jobs.json: %s", exc)
            return 0

    # ------------------------------------------------------------------
    # Worker
    # ------------------------------------------------------------------

    async def _worker(self) -> None:
        while True:
            job_id = await self._queue.get()
            try:
                await self._run_job(job_id)
            except Exception as exc:
                logger.exception("Unhandled error in worker for job %s: %s", job_id, exc)
            finally:
                self._queue.task_done()

    async def _run_job(self, job_id: str) -> None:
        job = self._jobs.get(job_id)
        if job is None:
            return  # Cancelled before we got here

        if self._cancel_flags.get(job_id):
            job.status = "cancelled"
            job.completed_at = datetime.now(timezone.utc).isoformat()
            self._jobs.pop(job_id, None)
            self._save_state()
            self._append_completed(job)
            await broadcast_job_update(job)
            return

        assert self._semaphore is not None
        async with self._semaphore:
            job.status = "running"
            job.started_at = datetime.now(timezone.utc).isoformat()
            self._save_state()
            await broadcast_job_update(job)

            pause_event = self._pause_events.get(job_id, asyncio.Event())
            pause_event.set()

            try:
                # Import here to avoid circular imports at module level
                from pipeline import run_pipeline

                await run_pipeline(
                    job=job,
                    pause_event=pause_event,
                    cancel_flag=self._cancel_flags,
                    broadcast_fn=broadcast_job_update,
                )

                if not self._cancel_flags.get(job_id):
                    job.status = "completed"
                    job.progress = 100
            except asyncio.CancelledError:
                job.status = "cancelled"
                job.error = "Cancelled"
            except Exception as exc:
                logger.exception("Pipeline error for job %s", job_id)
                job.status = "failed"
                job.error = str(exc)
            finally:
                job.completed_at = datetime.now(timezone.utc).isoformat()
                self._jobs.pop(job_id, None)
                self._save_state()
                self._append_completed(job)
                self._pause_events.pop(job_id, None)
                self._cancel_flags.pop(job_id, None)
                await broadcast_job_update(job)


# ---------------------------------------------------------------------------
# Module-level singleton
# ---------------------------------------------------------------------------

job_manager = JobManager()
