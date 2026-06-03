"""
Authentication and user management for PentestArsenal Backend.
Users are persisted to {DATA_DIR}/users.json.
JWT tokens via python-jose, passwords via passlib bcrypt.
"""
from __future__ import annotations

import json
import logging
import os
import re
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

import aiofiles
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel

from config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Crypto helpers
# ---------------------------------------------------------------------------

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

# ---------------------------------------------------------------------------
# Login rate limiter — max 10 attempts per IP per 15-minute window
# ---------------------------------------------------------------------------

_login_attempts: dict[str, list[datetime]] = defaultdict(list)
_RATE_LIMIT_MAX = 10
_RATE_LIMIT_WINDOW = timedelta(minutes=15)


def _check_rate_limit(ip: str) -> None:
    """Raise 429 if IP exceeded login attempt limit."""
    now = datetime.now(timezone.utc)
    cutoff = now - _RATE_LIMIT_WINDOW
    attempts = [t for t in _login_attempts[ip] if t > cutoff]
    _login_attempts[ip] = attempts
    if len(attempts) >= _RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=429,
            detail="Too many login attempts. Try again in 15 minutes.",
            headers={"Retry-After": "900"},
        )
    _login_attempts[ip].append(now)
# Optional variant — does not raise when header is absent (needed for query-param fallback)
_oauth2_optional = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


# ---------------------------------------------------------------------------
# Password strength validation
# ---------------------------------------------------------------------------

_SPECIAL_CHARS = re.compile(r'[!@#$%^&*()\-_=+\[\]{};:\'",.<>?/\\|`~]')


def validate_password_strength(password: str) -> None:
    """Raise ValueError if password doesn't meet complexity requirements."""
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters")
    if not re.search(r'[A-Z]', password):
        raise ValueError("Password must contain at least one uppercase letter")
    if not re.search(r'\d', password):
        raise ValueError("Password must contain at least one digit")
    if not _SPECIAL_CHARS.search(password):
        raise ValueError("Password must contain at least one special character")


# ---------------------------------------------------------------------------
# Session management — persist active JTIs to DATA_DIR/sessions.json
# Revoked JTIs persist to DATA_DIR/sessions_blocklist.json
# ---------------------------------------------------------------------------

def _sessions_path() -> str:
    return os.path.join(settings.DATA_DIR, "sessions.json")


def _blocklist_path() -> str:
    return os.path.join(settings.DATA_DIR, "sessions_blocklist.json")


def _load_sessions() -> list[dict]:
    p = _sessions_path()
    if not os.path.exists(p):
        return []
    try:
        with open(p, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []


def _save_sessions(sessions: list[dict]) -> None:
    os.makedirs(settings.DATA_DIR, exist_ok=True)
    with open(_sessions_path(), "w", encoding="utf-8") as f:
        json.dump(sessions, f, indent=2)


def _load_blocklist() -> set[str]:
    p = _blocklist_path()
    if not os.path.exists(p):
        return set()
    try:
        with open(p, "r", encoding="utf-8") as f:
            return set(json.load(f))
    except Exception:
        return set()


def _save_blocklist(bl: set[str]) -> None:
    os.makedirs(settings.DATA_DIR, exist_ok=True)
    with open(_blocklist_path(), "w", encoding="utf-8") as f:
        json.dump(list(bl), f)


def register_session(jti: str, username: str, ip: str = "", user_agent: str = "") -> None:
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.TOKEN_EXPIRE_MINUTES)
    sessions = _load_sessions()
    # Prune expired
    sessions = [s for s in sessions if datetime.fromisoformat(s["expires_at"]) > now]
    sessions.append({
        "jti": jti,
        "username": username,
        "created_at": now.isoformat(),
        "expires_at": expire.isoformat(),
        "ip": ip,
        "user_agent": user_agent,
    })
    _save_sessions(sessions)


def revoke_session(jti: str) -> None:
    bl = _load_blocklist()
    bl.add(jti)
    _save_blocklist(bl)
    sessions = [s for s in _load_sessions() if s["jti"] != jti]
    _save_sessions(sessions)


def revoke_all_user_sessions(username: str) -> int:
    sessions = _load_sessions()
    bl = _load_blocklist()
    to_revoke = [s["jti"] for s in sessions if s["username"] == username]
    bl.update(to_revoke)
    _save_blocklist(bl)
    remaining = [s for s in sessions if s["username"] != username]
    _save_sessions(remaining)
    return len(to_revoke)


def get_user_sessions(username: str) -> list[dict]:
    now = datetime.now(timezone.utc)
    bl = _load_blocklist()
    return [
        s for s in _load_sessions()
        if s["username"] == username
        and datetime.fromisoformat(s["expires_at"]) > now
        and s["jti"] not in bl
    ]


def is_jti_revoked(jti: str) -> bool:
    return jti in _load_blocklist()


def _users_path() -> str:
    return os.path.join(settings.DATA_DIR, "users.json")


# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------


class UserInDB(BaseModel):
    id: str
    username: str
    hashed_password: str
    role: str = "user"
    created_at: str
    active: bool = True
    totp_secret: Optional[str] = None
    totp_enabled: bool = False


class UserPublic(BaseModel):
    id: str
    username: str
    role: str
    created_at: str
    active: bool
    totp_enabled: bool = False


class LoginRequest(BaseModel):
    username: str
    password: str


class CreateUserRequest(BaseModel):
    username: str
    password: str
    role: str = "user"


class UpdateUserRequest(BaseModel):
    username: Optional[str] = None
    password: Optional[str] = None
    role: Optional[str] = None
    active: Optional[bool] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserPublic


class TotpRequiredResponse(BaseModel):
    requires_totp: bool = True
    partial_token: str


class TotpVerifyRequest(BaseModel):
    partial_token: str
    totp_code: str


# ---------------------------------------------------------------------------
# File I/O
# ---------------------------------------------------------------------------


def load_users() -> list[dict]:
    path = _users_path()
    if not os.path.exists(path):
        return []
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (json.JSONDecodeError, OSError) as exc:
        logger.error("Failed to load users.json: %s", exc)
        return []


def save_users(users: list[dict]) -> None:
    os.makedirs(settings.DATA_DIR, exist_ok=True)
    path = _users_path()
    try:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(users, f, indent=2)
    except OSError as exc:
        logger.error("Failed to save users.json: %s", exc)


# ---------------------------------------------------------------------------
# User CRUD
# ---------------------------------------------------------------------------


def get_user(username: str) -> Optional[UserInDB]:
    users = load_users()
    for u in users:
        if u.get("username") == username:
            return UserInDB(**u)
    return None


def get_user_by_id(user_id: str) -> Optional[UserInDB]:
    users = load_users()
    for u in users:
        if u.get("id") == user_id:
            return UserInDB(**u)
    return None


VALID_ROLES = ("admin", "pentester", "viewer")


def create_user(username: str, password: str, role: str = "pentester") -> UserInDB:
    if get_user(username):
        raise ValueError(f"User '{username}' already exists")
    if role not in VALID_ROLES:
        raise ValueError(f"Role must be one of: {', '.join(VALID_ROLES)}")
    validate_password_strength(password)

    users = load_users()
    new_user: dict = {
        "id": str(uuid.uuid4()),
        "username": username,
        "hashed_password": pwd_context.hash(password),
        "role": role,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "active": True,
    }
    users.append(new_user)
    save_users(users)
    return UserInDB(**new_user)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def ensure_default_admin() -> None:
    """Create default admin user if no users exist. Called on startup."""
    if not load_users():
        # Generate a cryptographically random password instead of a hardcoded default
        random_password = secrets.token_urlsafe(16)
        create_user("admin", random_password, role="admin")
        logger.warning(
            "\n" + "=" * 60 +
            f"\n  SENHA ADMIN GERADA AUTOMATICAMENTE: {random_password}" +
            "\n  Guarde-a agora — só é exibida uma vez." +
            "\n" + "=" * 60
        )
        # Also write to a one-time file for convenience
        cred_file = os.path.join(settings.DATA_DIR, ".initial_credentials")
        os.makedirs(settings.DATA_DIR, exist_ok=True)
        try:
            with open(cred_file, "w", encoding="utf-8") as f:
                f.write(f"username: admin\npassword: {random_password}\n")
            os.chmod(cred_file, 0o600)
        except Exception:
            pass
        logger.warning(
            "========================================================\n"
            f"  ADMIN USER CREATED — username: admin\n"
            f"  Password saved to: {cred_file}\n"
            "  Delete that file after your first login!\n"
            "========================================================"
        )


# ---------------------------------------------------------------------------
# JWT
# ---------------------------------------------------------------------------


def create_access_token(
    data: dict, expires_delta: Optional[timedelta] = None, jti: Optional[str] = None
) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.TOKEN_EXPIRE_MINUTES)
    )
    to_encode["exp"] = expire
    to_encode["jti"] = jti or str(uuid.uuid4())
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
        return payload
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


# ---------------------------------------------------------------------------
# FastAPI dependencies
# ---------------------------------------------------------------------------


async def get_current_user(token: str = Depends(oauth2_scheme)) -> UserInDB:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    payload = decode_token(token)
    username: Optional[str] = payload.get("sub")
    if username is None:
        raise credentials_exception

    jti: Optional[str] = payload.get("jti")
    if jti and is_jti_revoked(jti):
        raise credentials_exception

    user = get_user(username)
    if user is None or not user.active:
        raise credentials_exception
    return user


async def require_admin(user: UserInDB = Depends(get_current_user)) -> UserInDB:
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return user


async def require_pentester(user: UserInDB = Depends(get_current_user)) -> UserInDB:
    """Admin or pentester — blocks viewer-only accounts from write operations."""
    if user.role not in ("admin", "pentester"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pentester or admin privileges required",
        )
    return user


async def get_current_user_flexible(
    bearer: Optional[str] = Depends(_oauth2_optional),
    token: Optional[str] = Query(None, alias="token"),
) -> UserInDB:
    """Like get_current_user but also accepts ?token= query param.
    Used for endpoints loaded directly by the browser (e.g. <img src>).
    """
    resolved = bearer or token
    if not resolved:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    payload = decode_token(resolved)
    username: Optional[str] = payload.get("sub")
    if username is None:
        raise credentials_exception
    user = get_user(username)
    if user is None or not user.active:
        raise credentials_exception
    return user


# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------

auth_router = APIRouter(prefix="/api/auth", tags=["auth"])
users_router = APIRouter(prefix="/api/users", tags=["users"])


def _user_public(user: UserInDB) -> UserPublic:
    return UserPublic(
        id=user.id,
        username=user.username,
        role=user.role,
        created_at=user.created_at,
        active=user.active,
        totp_enabled=user.totp_enabled,
    )


@auth_router.post("/login")
async def login(req: LoginRequest, request: Request):
    client_ip = (request.headers.get("X-Forwarded-For") or "").split(",")[0].strip() or (
        request.client.host if request.client else "unknown"
    )
    _check_rate_limit(client_ip)
    user = get_user(req.username)
    if not user or not user.active or not verify_password(req.password, user.hashed_password):
        try:
            from audit_log import log_action
            log_action("auth.login.failed", req.username, ip=client_ip)
        except Exception:
            pass
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # If TOTP is enabled, issue short-lived partial token instead of full JWT
    if user.totp_enabled:
        partial = create_access_token(
            {"sub": user.username, "totp_pending": True},
            expires_delta=timedelta(minutes=5),
        )
        return TotpRequiredResponse(requires_totp=True, partial_token=partial)

    jti = str(uuid.uuid4())
    token = create_access_token({"sub": user.username}, jti=jti)
    ua = request.headers.get("User-Agent", "")[:200]
    register_session(jti, user.username, ip=client_ip, user_agent=ua)
    try:
        from audit_log import log_action
        log_action("auth.login", user.username, ip=client_ip)
    except Exception:
        pass
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=_user_public(user),
    )


@auth_router.post("/totp/verify", response_model=TokenResponse)
async def totp_verify(req: TotpVerifyRequest):
    """Second step: validate TOTP code and return full JWT."""
    credentials_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired session",
    )
    try:
        payload = jwt.decode(req.partial_token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        raise credentials_exc

    if not payload.get("totp_pending"):
        raise credentials_exc

    username = payload.get("sub")
    user = get_user(username) if username else None
    if not user or not user.active or not user.totp_enabled or not user.totp_secret:
        raise credentials_exc

    try:
        import pyotp
        totp = pyotp.TOTP(user.totp_secret)
        if not totp.verify(req.totp_code, valid_window=1):
            raise HTTPException(status_code=401, detail="Invalid TOTP code")
    except ImportError:
        raise HTTPException(status_code=503, detail="pyotp not installed")

    jti = str(uuid.uuid4())
    token = create_access_token({"sub": user.username}, jti=jti)
    register_session(jti, user.username)
    try:
        from audit_log import log_action
        log_action("auth.login.totp", user.username)
    except Exception:
        pass
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=_user_public(user),
    )


@auth_router.post("/totp/setup")
async def totp_setup(current_user: UserInDB = Depends(get_current_user)):
    """Generate a new TOTP secret for the current user (does not enable 2FA yet)."""
    try:
        import pyotp
    except ImportError:
        raise HTTPException(status_code=503, detail="pyotp not installed")

    secret = pyotp.random_base32()
    totp = pyotp.TOTP(secret)
    uri = totp.provisioning_uri(name=current_user.username, issuer_name="PentestArsenal")

    # Store pending secret (not yet enabled)
    users = load_users()
    for u in users:
        if u["id"] == current_user.id:
            u["totp_secret"] = secret
            break
    save_users(users)

    return {"secret": secret, "uri": uri}


@auth_router.post("/totp/enable")
async def totp_enable(
    body: dict,
    current_user: UserInDB = Depends(get_current_user),
):
    """Confirm TOTP setup by verifying a code, then enable 2FA."""
    code = str(body.get("code", "")).strip()
    if not code:
        raise HTTPException(status_code=400, detail="TOTP code required")

    try:
        import pyotp
    except ImportError:
        raise HTTPException(status_code=503, detail="pyotp not installed")

    # Reload user to get pending secret
    users = load_users()
    user_dict = next((u for u in users if u["id"] == current_user.id), None)
    if not user_dict or not user_dict.get("totp_secret"):
        raise HTTPException(status_code=400, detail="Run /totp/setup first")

    totp = pyotp.TOTP(user_dict["totp_secret"])
    if not totp.verify(code, valid_window=1):
        raise HTTPException(status_code=401, detail="Invalid TOTP code")

    user_dict["totp_enabled"] = True
    save_users(users)
    return {"detail": "2FA enabled successfully"}


@auth_router.post("/totp/disable")
async def totp_disable(current_user: UserInDB = Depends(get_current_user)):
    """Disable 2FA for the current user."""
    users = load_users()
    for u in users:
        if u["id"] == current_user.id:
            u["totp_enabled"] = False
            u["totp_secret"] = None
            break
    save_users(users)
    return {"detail": "2FA disabled"}


@auth_router.get("/me", response_model=UserPublic)
async def me(current_user: UserInDB = Depends(get_current_user)):
    return _user_public(current_user)


# --- Users management (admin only) ---


@users_router.get("/", response_model=list[UserPublic])
async def list_users(_: UserInDB = Depends(require_admin)):
    users = load_users()
    return [
        UserPublic(
            id=u["id"],
            username=u["username"],
            role=u["role"],
            created_at=u["created_at"],
            active=u["active"],
            totp_enabled=u.get("totp_enabled", False),
        )
        for u in users
    ]


@users_router.post("/", response_model=UserPublic, status_code=201)
async def create_user_endpoint(
    req: CreateUserRequest, current_user: UserInDB = Depends(require_admin)
):
    try:
        user = create_user(req.username, req.password, req.role)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    try:
        from audit_log import log_action
        log_action("user.create", current_user.username, target=user.username, details={"role": user.role})
    except Exception:
        pass
    return _user_public(user)


@users_router.put("/{user_id}", response_model=UserPublic)
async def update_user_endpoint(
    user_id: str,
    req: UpdateUserRequest,
    current_user: UserInDB = Depends(require_admin),
):
    users = load_users()
    target = next((u for u in users if u["id"] == user_id), None)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")

    if req.username is not None:
        # Check uniqueness
        if any(
            u["username"] == req.username and u["id"] != user_id for u in users
        ):
            raise HTTPException(status_code=400, detail="Username already taken")
        target["username"] = req.username
    if req.password is not None:
        try:
            validate_password_strength(req.password)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        target["hashed_password"] = pwd_context.hash(req.password)
    if req.role is not None:
        if req.role not in VALID_ROLES:
            raise HTTPException(status_code=400, detail=f"Role must be one of: {', '.join(VALID_ROLES)}")
        target["role"] = req.role
    if req.active is not None:
        target["active"] = req.active

    save_users(users)
    return UserPublic(
        id=target["id"],
        username=target["username"],
        role=target["role"],
        created_at=target["created_at"],
        active=target["active"],
        totp_enabled=target.get("totp_enabled", False),
    )


@users_router.delete("/{user_id}", status_code=204)
async def delete_user_endpoint(
    user_id: str,
    current_user: UserInDB = Depends(require_admin),
):
    if current_user.id == user_id:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    users = load_users()
    target_user = next((u for u in users if u["id"] == user_id), None)
    new_users = [u for u in users if u["id"] != user_id]
    if len(new_users) == len(users):
        raise HTTPException(status_code=404, detail="User not found")
    save_users(new_users)
    try:
        from audit_log import log_action
        log_action("user.delete", current_user.username, target=target_user["username"] if target_user else user_id)
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Session management endpoints
# ---------------------------------------------------------------------------

@auth_router.get("/sessions")
async def list_sessions(current_user: UserInDB = Depends(get_current_user)) -> list[dict]:
    """List all active sessions for the current user."""
    return get_user_sessions(current_user.username)


@auth_router.delete("/sessions/{jti}", status_code=204)
async def revoke_session_endpoint(
    jti: str,
    current_user: UserInDB = Depends(get_current_user),
) -> None:
    """Revoke a specific session by JTI."""
    sessions = get_user_sessions(current_user.username)
    if not any(s["jti"] == jti for s in sessions):
        raise HTTPException(status_code=404, detail="Session not found")
    revoke_session(jti)
    try:
        from audit_log import log_action
        log_action("auth.session.revoke", current_user.username, details={"jti": jti[:8]})
    except Exception:
        pass


@auth_router.delete("/sessions", status_code=204)
async def revoke_all_sessions(current_user: UserInDB = Depends(get_current_user)) -> None:
    """Revoke all active sessions for the current user."""
    count = revoke_all_user_sessions(current_user.username)
    try:
        from audit_log import log_action
        log_action("auth.session.revoke_all", current_user.username, details={"count": count})
    except Exception:
        pass


# ---------------------------------------------------------------------------
# SSO / OAuth2 — Google and GitHub
# ---------------------------------------------------------------------------

import hashlib
import secrets
from fastapi.responses import RedirectResponse

_SSO_STATES: dict[str, tuple[str, float]] = {}  # state -> (provider, expires_at)
_SSO_STATE_TTL = 600  # 10 minutes

_OAUTH_CONFIG = {
    "google": {
        "auth_url":    "https://accounts.google.com/o/oauth2/v2/auth",
        "token_url":   "https://oauth2.googleapis.com/token",
        "userinfo_url":"https://openidconnect.googleapis.com/v1/userinfo",
        "scope":       "openid email profile",
    },
    "github": {
        "auth_url":    "https://github.com/login/oauth/authorize",
        "token_url":   "https://github.com/login/oauth/access_token",
        "userinfo_url":"https://api.github.com/user",
        "scope":       "user:email",
    },
}


def _sso_client_id(provider: str) -> str:
    return settings.GOOGLE_CLIENT_ID if provider == "google" else settings.GITHUB_CLIENT_ID


def _sso_client_secret(provider: str) -> str:
    return settings.GOOGLE_CLIENT_SECRET if provider == "google" else settings.GITHUB_CLIENT_SECRET


def _sso_redirect_uri(provider: str, request: Request) -> str:
    base = f"{request.url.scheme}://{request.url.netloc}"
    return f"{base}/api/auth/sso/{provider}/callback"


@auth_router.get("/sso/providers")
async def sso_providers() -> dict:
    """Return which SSO providers are configured."""
    return {
        "google": bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET),
        "github": bool(settings.GITHUB_CLIENT_ID and settings.GITHUB_CLIENT_SECRET),
    }


@auth_router.get("/sso/{provider}")
async def sso_start(provider: str, request: Request) -> RedirectResponse:
    """Redirect user to the OAuth2 provider authorization page."""
    if provider not in _OAUTH_CONFIG:
        raise HTTPException(400, detail=f"Unknown SSO provider: {provider}")
    if not _sso_client_id(provider):
        raise HTTPException(400, detail=f"SSO provider '{provider}' is not configured")

    cfg = _OAUTH_CONFIG[provider]
    state = secrets.token_urlsafe(32)
    import time as _time
    # Purge expired states before adding new one
    now = _time.time()
    expired = [k for k, (_, exp) in list(_SSO_STATES.items()) if now > exp]
    for k in expired:
        del _SSO_STATES[k]
    _SSO_STATES[state] = (provider, now + _SSO_STATE_TTL)

    params = {
        "client_id":     _sso_client_id(provider),
        "redirect_uri":  _sso_redirect_uri(provider, request),
        "response_type": "code",
        "scope":         cfg["scope"],
        "state":         state,
    }
    if provider == "google":
        params["access_type"] = "online"
        params["prompt"] = "select_account"

    from urllib.parse import urlencode
    url = cfg["auth_url"] + "?" + urlencode(params)
    return RedirectResponse(url=url)


@auth_router.get("/sso/{provider}/callback")
async def sso_callback(provider: str, request: Request, code: str = "", state: str = "", error: str = "") -> RedirectResponse:
    """Handle OAuth2 callback, exchange code for token, create/login user."""
    import aiohttp as _aiohttp

    frontend_base = settings.FRONTEND_DIR  # points to dist/ on disk; use origin from request
    app_base = f"{request.url.scheme}://{request.url.netloc}"

    if error:
        return RedirectResponse(url=f"{app_base}/#sso_error={error}")

    if provider not in _OAUTH_CONFIG:
        return RedirectResponse(url=f"{app_base}/#sso_error=unknown_provider")

    # Validate state to prevent CSRF (also check expiry)
    import time as _time
    state_entry = _SSO_STATES.pop(state, None)
    expected_provider = state_entry[0] if state_entry else None
    state_expires = state_entry[1] if state_entry else 0
    if expected_provider != provider or _time.time() > state_expires:
        return RedirectResponse(url=f"{app_base}/#sso_error=invalid_state")

    cfg = _OAUTH_CONFIG[provider]

    try:
        async with _aiohttp.ClientSession() as session:
            # Exchange code for access token
            token_data = {
                "client_id":     _sso_client_id(provider),
                "client_secret": _sso_client_secret(provider),
                "code":          code,
                "redirect_uri":  _sso_redirect_uri(provider, request),
                "grant_type":    "authorization_code",
            }
            headers = {"Accept": "application/json"}
            async with session.post(cfg["token_url"], data=token_data, headers=headers, timeout=_aiohttp.ClientTimeout(total=10)) as resp:
                token_resp = await resp.json(content_type=None)

            access_token = token_resp.get("access_token", "")
            if not access_token:
                return RedirectResponse(url=f"{app_base}/#sso_error=no_access_token")

            # Fetch user info
            async with session.get(
                cfg["userinfo_url"],
                headers={"Authorization": f"Bearer {access_token}", "Accept": "application/json"},
                timeout=_aiohttp.ClientTimeout(total=10),
            ) as resp:
                user_info = await resp.json(content_type=None)

    except Exception as exc:
        logger.error("SSO %s token exchange failed: %s", provider, exc)
        return RedirectResponse(url=f"{app_base}/#sso_error=token_exchange_failed")

    # Extract email and name
    if provider == "google":
        email = user_info.get("email", "")
        name  = user_info.get("name", "") or user_info.get("given_name", "")
    else:  # github
        email = user_info.get("email", "") or ""
        name  = user_info.get("login", "") or user_info.get("name", "")

    if not email and not name:
        return RedirectResponse(url=f"{app_base}/#sso_error=no_user_info")

    # Derive a stable username: provider_<hash of email/id>
    identifier = email or str(user_info.get("id", name))
    username_base = (email.split("@")[0] if email else name).lower()
    username_base = re.sub(r"[^a-z0-9_]", "_", username_base)[:20]
    suffix = hashlib.sha256(identifier.encode()).hexdigest()[:6]
    username = f"{provider}_{username_base}_{suffix}"

    # Find or create user
    existing = get_user(username)
    if not existing:
        users = load_users()
        new_user: dict = {
            "id":              str(uuid.uuid4()),
            "username":        username,
            "hashed_password": "",  # SSO users have no local password
            "role":            settings.SSO_DEFAULT_ROLE,
            "created_at":      datetime.now(timezone.utc).isoformat(),
            "active":          True,
            "sso_provider":    provider,
            "sso_email":       email,
            "sso_name":        name,
        }
        users.append(new_user)
        save_users(users)
        user = UserInDB(**new_user)
        logger.info("SSO: new user created: %s (%s via %s)", username, email, provider)
    else:
        user = existing

    if not user.active:
        return RedirectResponse(url=f"{app_base}/#sso_error=account_disabled")

    jwt_token = create_access_token({"sub": user.username, "role": user.role})
    try:
        from audit_log import log_action
        log_action("auth.sso.login", user.username, details={"provider": provider, "email": email})
    except Exception:
        pass

    return RedirectResponse(url=f"{app_base}/#sso_token={jwt_token}&sso_user={username}")
