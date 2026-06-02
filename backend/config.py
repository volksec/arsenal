"""
Configuration management for PentestArsenal Backend.
Uses pydantic-settings for environment variable support.
SECRET_KEY is auto-generated on first run if not provided.
"""
from __future__ import annotations

import os
import uuid
from typing import Any

from pydantic import field_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"
    TOKEN_EXPIRE_MINUTES: int = 480

    MAX_WORKERS: int = 3
    MAX_TOOL_WORKERS: dict[str, int] = {"nuclei": 2, "nikto": 1, "ffuf": 2}

    HOST: str = "0.0.0.0"
    PORT: int = 5000

    HTTPS: bool = False
    SSL_CERT: str = "certs/cert.pem"
    SSL_KEY: str = "certs/key.pem"

    DATA_DIR: str = "recon_data"

    CLEANUP_ENABLED: bool = True
    CLEANUP_INTERVAL_HOURS: int = 24
    RETENTION_DAYS_SCREENSHOTS: int = 30
    RETENTION_DAYS_LOGS: int = 7

    FRONTEND_DIR: str = "../dist"
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://localhost:4173",
    ]

    # SSO / OAuth2
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GITHUB_CLIENT_ID: str = ""
    GITHUB_CLIENT_SECRET: str = ""
    # Role assigned to new SSO users (admin / pentester / viewer)
    SSO_DEFAULT_ROLE: str = "pentester"

    # AI Assistant
    ANTHROPIC_API_KEY: str = ""
    AI_MODEL: str = "claude-haiku-4-5-20251001"

    # Integrations
    NOTION_API_KEY: str = ""
    NOTION_DATABASE_ID: str = ""
    JIRA_URL: str = ""
    JIRA_EMAIL: str = ""
    JIRA_API_TOKEN: str = ""
    JIRA_PROJECT_KEY: str = ""
    SLACK_WEBHOOK_URL: str = ""

    # GitHub Issues integration
    GITHUB_TOKEN: str = ""
    GITHUB_REPO: str = ""  # format: owner/repo

    # Bug Programs
    HACKERONE_USERNAME: str = ""
    HACKERONE_API_TOKEN: str = ""
    BUGCROWD_EMAIL: str = ""
    BUGCROWD_API_TOKEN: str = ""

    # SysReptor
    SYSREPTOR_URL: str = ""
    SYSREPTOR_API_TOKEN: str = ""

    # Notifications (Discord / Telegram / Email)
    DISCORD_WEBHOOK_URL: str = ""
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_CHAT_ID: str = ""
    NOTIFY_ON_COMPLETE: bool = True
    NOTIFY_ON_CRITICAL: bool = True

    # SMTP Email
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASS: str = ""
    SMTP_FROM: str = ""
    SMTP_TO: str = ""
    SMTP_TLS: bool = True

    # Generic Webhook
    WEBHOOK_URL: str = ""
    WEBHOOK_SECRET: str = ""

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}

    @field_validator("MAX_TOOL_WORKERS", mode="before")
    @classmethod
    def parse_tool_workers(cls, v: Any) -> dict[str, int]:
        if isinstance(v, str):
            import json
            return json.loads(v)
        return v

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v: Any) -> list[str]:
        if isinstance(v, str):
            import json
            try:
                return json.loads(v)
            except Exception:
                return [o.strip() for o in v.split(",") if o.strip()]
        return v

    def resolve_secret_key(self) -> None:
        """
        If SECRET_KEY is empty, load from .secret_key file in DATA_DIR.
        If that file doesn't exist, generate a UUID4, save it, and use it.
        """
        if self.SECRET_KEY:
            return

        os.makedirs(self.DATA_DIR, exist_ok=True)
        key_file = os.path.join(self.DATA_DIR, ".secret_key")

        if os.path.exists(key_file):
            with open(key_file, "r", encoding="utf-8") as f:
                key = f.read().strip()
        else:
            key = str(uuid.uuid4())
            with open(key_file, "w", encoding="utf-8") as f:
                f.write(key)

        # Pydantic models are immutable by default; use object.__setattr__
        object.__setattr__(self, "SECRET_KEY", key)


settings = Settings()
settings.resolve_secret_key()
