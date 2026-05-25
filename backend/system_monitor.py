"""
System resource monitoring for PentestArsenal Backend.
Uses psutil to collect CPU, memory, disk, and network metrics.
"""
from __future__ import annotations

import logging

import psutil

logger = logging.getLogger(__name__)

# Threshold percentages for generating warnings
CPU_WARN_THRESHOLD = 85.0
MEMORY_WARN_THRESHOLD = 90.0
DISK_WARN_THRESHOLD = 90.0


def get_stats() -> dict:
    """
    Collect current system resource metrics.
    Returns a dict with cpu, memory, disk, network stats, and any warnings.
    """
    warnings: list[str] = []

    try:
        cpu_percent = psutil.cpu_percent(interval=0.5)
    except Exception as exc:
        logger.warning("Failed to get CPU stats: %s", exc)
        cpu_percent = 0.0

    try:
        vm = psutil.virtual_memory()
        mem_percent = vm.percent
        mem_used_gb = round(vm.used / 1e9, 1)
        mem_total_gb = round(vm.total / 1e9, 1)
    except Exception as exc:
        logger.warning("Failed to get memory stats: %s", exc)
        mem_percent = 0.0
        mem_used_gb = 0.0
        mem_total_gb = 0.0

    try:
        # Use the root partition; on Windows this might be 'C:\\'
        _disk_path = "/"
        try:
            du = psutil.disk_usage(_disk_path)
        except Exception:
            # Fallback for Windows
            import os
            _disk_path = os.path.splitdrive(os.getcwd())[0] + "\\"
            du = psutil.disk_usage(_disk_path)
        disk_percent = du.percent
        disk_used_gb = round(du.used / 1e9, 1)
        disk_total_gb = round(du.total / 1e9, 1)
    except Exception as exc:
        logger.warning("Failed to get disk stats: %s", exc)
        disk_percent = 0.0
        disk_used_gb = 0.0
        disk_total_gb = 0.0

    try:
        net = psutil.net_io_counters()
        net_sent_mb = round(net.bytes_sent / 1e6, 1)
        net_recv_mb = round(net.bytes_recv / 1e6, 1)
    except Exception as exc:
        logger.warning("Failed to get network stats: %s", exc)
        net_sent_mb = 0.0
        net_recv_mb = 0.0

    # Generate warnings for exceeded thresholds
    if cpu_percent > CPU_WARN_THRESHOLD:
        warnings.append(f"High CPU usage: {cpu_percent:.1f}% (threshold: {CPU_WARN_THRESHOLD}%)")
    if mem_percent > MEMORY_WARN_THRESHOLD:
        warnings.append(
            f"High memory usage: {mem_percent:.1f}% ({mem_used_gb}GB / {mem_total_gb}GB)"
        )
    if disk_percent > DISK_WARN_THRESHOLD:
        warnings.append(
            f"High disk usage: {disk_percent:.1f}% ({disk_used_gb}GB / {disk_total_gb}GB)"
        )

    return {
        "cpu": cpu_percent,
        "memory": mem_percent,
        "memory_used_gb": mem_used_gb,
        "memory_total_gb": mem_total_gb,
        "disk": disk_percent,
        "disk_used_gb": disk_used_gb,
        "disk_total_gb": disk_total_gb,
        "net_sent_mb": net_sent_mb,
        "net_recv_mb": net_recv_mb,
        "warnings": warnings,
    }
