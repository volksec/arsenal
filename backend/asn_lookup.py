"""
ASN Lookup for PentestArsenal.
Resolves an IP or domain to ASN, org, CIDR blocks, and country via bgp.he.net / rdap.
"""
from __future__ import annotations

import asyncio
import ipaddress
import socket
from typing import Optional

import aiohttp
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import UserInDB, get_current_user

asn_router = APIRouter(prefix="/api/asn", tags=["asn"])

_TIMEOUT = aiohttp.ClientTimeout(total=15)
_HEADERS = {"User-Agent": "PentestArsenal/3.0 (security research)"}


class AsnRequest(BaseModel):
    target: str  # IP or domain or ASN (AS12345)


async def _resolve_ip(target: str) -> str:
    """Resolve domain to IP if needed."""
    try:
        ipaddress.ip_address(target)
        return target
    except ValueError:
        pass
    try:
        loop = asyncio.get_event_loop()
        info = await loop.getaddrinfo(target, None, type=socket.SOCK_STREAM)
        return info[0][4][0]
    except Exception:
        raise HTTPException(status_code=400, detail=f"Cannot resolve: {target}")


async def _ipinfo(ip: str, session: aiohttp.ClientSession) -> dict:
    """Query ipinfo.io for IP metadata."""
    try:
        async with session.get(
            f"https://ipinfo.io/{ip}/json",
            headers={**_HEADERS, "Accept": "application/json"},
            timeout=_TIMEOUT,
        ) as resp:
            if resp.status == 200:
                return await resp.json(content_type=None)
    except Exception:
        pass
    return {}


async def _rdap_asn(asn_num: str, session: aiohttp.ClientSession) -> dict:
    """Query ARIN RDAP for ASN details."""
    try:
        async with session.get(
            f"https://rdap.arin.net/registry/autnum/{asn_num}",
            headers=_HEADERS,
            timeout=_TIMEOUT,
        ) as resp:
            if resp.status == 200:
                return await resp.json(content_type=None)
    except Exception:
        pass
    return {}


async def _bgpview_prefixes(asn_num: str, session: aiohttp.ClientSession) -> list[str]:
    """Get announced prefixes for an ASN via bgpview.io."""
    try:
        async with session.get(
            f"https://api.bgpview.io/asn/{asn_num}/prefixes",
            headers=_HEADERS,
            timeout=_TIMEOUT,
        ) as resp:
            if resp.status == 200:
                data = await resp.json(content_type=None)
                prefixes: list[str] = []
                for p in data.get("data", {}).get("ipv4_prefixes", [])[:30]:
                    prefixes.append(p.get("prefix", ""))
                return [p for p in prefixes if p]
    except Exception:
        pass
    return []


@asn_router.post("/lookup")
async def asn_lookup(
    req: AsnRequest,
    _: UserInDB = Depends(get_current_user),
) -> dict:
    target = req.target.strip()
    if not target:
        raise HTTPException(status_code=400, detail="Target is required")

    # Detect if target is an ASN number
    asn_direct: Optional[str] = None
    if target.upper().startswith("AS") and target[2:].isdigit():
        asn_direct = target[2:]
    elif target.isdigit():
        asn_direct = target

    result: dict = {"target": target, "ip": None, "asn": None, "org": None,
                    "country": None, "city": None, "prefixes": [], "rdap": None}

    async with aiohttp.ClientSession(headers=_HEADERS) as session:
        if asn_direct:
            result["asn"] = f"AS{asn_direct}"
            rdap = await _rdap_asn(asn_direct, session)
            if rdap:
                result["org"] = rdap.get("name", "") or rdap.get("handle", "")
                result["rdap"] = {
                    "handle": rdap.get("handle", ""),
                    "name": rdap.get("name", ""),
                    "type": rdap.get("type", ""),
                }
            result["prefixes"] = await _bgpview_prefixes(asn_direct, session)
        else:
            ip = await _resolve_ip(target)
            result["ip"] = ip
            info = await _ipinfo(ip, session)
            if info:
                result["org"] = info.get("org", "")
                result["country"] = info.get("country", "")
                result["city"] = info.get("city", "")
                raw_asn = info.get("org", "")
                if raw_asn.startswith("AS"):
                    parts = raw_asn.split(" ", 1)
                    asn_num = parts[0][2:]
                    result["asn"] = parts[0]
                    if asn_num.isdigit():
                        result["prefixes"] = await _bgpview_prefixes(asn_num, session)
                        rdap = await _rdap_asn(asn_num, session)
                        if rdap:
                            result["rdap"] = {
                                "handle": rdap.get("handle", ""),
                                "name": rdap.get("name", ""),
                                "type": rdap.get("type", ""),
                            }

    return result
