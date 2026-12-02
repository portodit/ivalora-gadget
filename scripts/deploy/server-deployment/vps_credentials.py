"""Helper baca kredensial VPS dari file .env.deploy.local (di-gitignore) atau env var.

File kredensial lokal: .env.deploy.local di root repo (tidak di-commit).
"""
import os
from pathlib import Path

ENV_FILE = Path(__file__).resolve().parents[3] / ".env.deploy.local"


def load_vps_credentials():
    """Return (host, user, password). Prioritas: env var, lalu .env.deploy.local."""
    host = os.environ.get("VPS_HOST")
    user = os.environ.get("VPS_USER")
    password = os.environ.get("VPS_PASS")

    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key == "VPS_HOST" and not host:
                host = value
            elif key == "VPS_USER" and not user:
                user = value
            elif key == "VPS_PASS" and not password:
                password = value

    missing = [n for n, v in (("VPS_HOST", host), ("VPS_USER", user), ("VPS_PASS", password)) if not v]
    if missing:
        raise SystemExit(f"Kredensial belum lengkap: {', '.join(missing)}. Isi .env.deploy.local atau set env var.")

    return host, user, password
