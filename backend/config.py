"""Server-side configuration loader. Never exposes secrets to client bundles."""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent


@dataclass
class Settings:
    root: Path
    gemini_api_key: str
    gemini_model: str
    app_secret: str
    app_host: str
    app_port: int
    session_ttl_hours: int
    db_path: Path
    uploads_dir: Path
    frontend_dist: Path
    naukri_api_key: str = ""
    linkedin_rapidapi_key: str = ""
    indeed_publisher_id: str = ""
    allow_global_gemini_key: bool = False


def _resolve_secret(env_path: Path) -> str:
    existing = os.getenv("APP_SECRET", "").strip()
    if existing and existing != "change-this-to-a-long-random-secret":
        return existing
    # Generate and persist a stable local secret if missing so sessions survive restarts
    secret_file = env_path.parent / "data" / ".app_secret"
    secret_file.parent.mkdir(parents=True, exist_ok=True)
    if secret_file.exists():
        val = secret_file.read_text(encoding="utf-8").strip()
        if val:
            return val
    generated = secrets.token_urlsafe(48)
    secret_file.write_text(generated, encoding="utf-8")
    return generated


def load_settings(root: Path | None = None) -> Settings:
    base = root or PROJECT_ROOT
    env_path = base / ".env"
    load_dotenv(env_path, override=True)

    data_dir = base / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    uploads_dir = data_dir / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)

    return Settings(
        root=base,
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite",
        app_secret=_resolve_secret(env_path),
        app_host=os.getenv("APP_HOST", "127.0.0.1").strip(),
        app_port=int(os.getenv("APP_PORT", "8765")),
        session_ttl_hours=int(os.getenv("SESSION_TTL_HOURS", "168")),
        db_path=data_dir / "meridian.db",
        uploads_dir=uploads_dir,
        frontend_dist=base / "frontend" / "dist",
        naukri_api_key=os.getenv("NAUKRI_API_KEY", "").strip(),
        linkedin_rapidapi_key=os.getenv("LINKEDIN_RAPIDAPI_KEY", "").strip(),
        indeed_publisher_id=os.getenv("INDEED_PUBLISHER_ID", "").strip(),
        allow_global_gemini_key=os.getenv("ALLOW_GLOBAL_GEMINI_KEY", "false").strip().lower() in {"1", "true", "yes"},
    )
