"""
Tool availability checking and installation helpers for PentestArsenal Backend.
"""
from __future__ import annotations

import asyncio
import logging
import shutil
import sys
from typing import Optional

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Tool definitions
# ---------------------------------------------------------------------------

TOOLS: dict[str, dict] = {
    "subfinder": {
        "cmd": "subfinder",
        "install_hint": "go install -v github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest",
        "available": False,
    },
    "amass": {
        "cmd": "amass",
        "install_hint": "go install -v github.com/owasp-amass/amass/v4/...@master",
        "available": False,
    },
    "assetfinder": {
        "cmd": "assetfinder",
        "install_hint": "go install github.com/tomnomnom/assetfinder@latest",
        "available": False,
    },
    "findomain": {
        "cmd": "findomain",
        "install_hint": "https://github.com/findomain/findomain/releases (download binary)",
        "available": False,
    },
    "httpx": {
        "cmd": "httpx",
        "install_hint": "go install -v github.com/projectdiscovery/httpx/cmd/httpx@latest",
        "available": False,
    },
    "dnsx": {
        "cmd": "dnsx",
        "install_hint": "go install -v github.com/projectdiscovery/dnsx/cmd/dnsx@latest",
        "available": False,
    },
    "ffuf": {
        "cmd": "ffuf",
        "install_hint": "go install github.com/ffuf/ffuf/v2@latest",
        "available": False,
    },
    "feroxbuster": {
        "cmd": "feroxbuster",
        "install_hint": "cargo install feroxbuster  OR  apt install feroxbuster",
        "available": False,
    },
    "nuclei": {
        "cmd": "nuclei",
        "install_hint": "go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest",
        "available": False,
    },
    "nikto": {
        "cmd": "nikto",
        "install_hint": "apt install nikto  OR  https://github.com/sullo/nikto",
        "available": False,
    },
    "gowitness": {
        "cmd": "gowitness",
        "install_hint": "go install github.com/sensepost/gowitness@latest",
        "available": False,
    },
    "nmap": {
        "cmd": "nmap",
        "install_hint": "apt install nmap  OR  https://nmap.org/download.html",
        "available": False,
    },
    "masscan": {
        "cmd": "masscan",
        "install_hint": "apt install masscan  OR  https://github.com/robertdavidgraham/masscan",
        "available": False,
    },
}

# Install commands — keyed by tool name
_INSTALL_COMMANDS: dict[str, list[str]] = {
    "subfinder": ["go", "install", "-v", "github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest"],
    "amass": ["go", "install", "-v", "github.com/owasp-amass/amass/v4/...@master"],
    "assetfinder": ["go", "install", "github.com/tomnomnom/assetfinder@latest"],
    "httpx": ["go", "install", "-v", "github.com/projectdiscovery/httpx/cmd/httpx@latest"],
    "dnsx": ["go", "install", "-v", "github.com/projectdiscovery/dnsx/cmd/dnsx@latest"],
    "ffuf": ["go", "install", "github.com/ffuf/ffuf/v2@latest"],
    "nuclei": ["go", "install", "-v", "github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest"],
    "gowitness": ["go", "install", "github.com/sensepost/gowitness@latest"],
    "nikto": ["apt-get", "install", "-y", "nikto"],
    "nmap": ["apt-get", "install", "-y", "nmap"],
    "masscan": ["apt-get", "install", "-y", "masscan"],
    "feroxbuster": ["apt-get", "install", "-y", "feroxbuster"],
}


def check_tools() -> dict[str, dict]:
    """
    Check availability of all recon tools via shutil.which().
    Updates the global TOOLS dict and returns a summary.
    """
    result: dict[str, dict] = {}
    for name, info in TOOLS.items():
        available = shutil.which(info["cmd"]) is not None
        TOOLS[name]["available"] = available
        result[name] = {
            "available": available,
            "install_hint": info["install_hint"],
        }
        if not available:
            logger.debug("Tool not found: %s", name)
    return result


async def try_install(tool_name: str) -> bool:
    """
    Attempt to install a tool using its predefined install command.
    Returns True if the install command exited with code 0, False otherwise.
    """
    if tool_name not in TOOLS:
        logger.warning("Unknown tool: %s", tool_name)
        return False

    cmd = _INSTALL_COMMANDS.get(tool_name)
    if not cmd:
        logger.warning("No install command defined for tool: %s", tool_name)
        return False

    # Check if installer binary is available
    if not shutil.which(cmd[0]):
        logger.warning(
            "Install binary '%s' not found for tool '%s'", cmd[0], tool_name
        )
        return False

    logger.info("Installing %s: %s", tool_name, " ".join(cmd))
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout_bytes, stderr_bytes = await asyncio.wait_for(
            proc.communicate(), timeout=300
        )
        rc = proc.returncode
        if rc == 0:
            logger.info("Successfully installed %s", tool_name)
            TOOLS[tool_name]["available"] = shutil.which(TOOLS[tool_name]["cmd"]) is not None
            return True
        else:
            stderr_str = stderr_bytes.decode("utf-8", errors="replace")
            logger.warning(
                "Install of %s failed (rc=%d): %s", tool_name, rc, stderr_str[:500]
            )
            return False
    except asyncio.TimeoutError:
        logger.error("Install of %s timed out", tool_name)
        return False
    except Exception as exc:
        logger.error("Install of %s raised exception: %s", tool_name, exc)
        return False
