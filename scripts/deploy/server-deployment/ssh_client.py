"""Koneksi SSH terverifikasi ke VPS.

Host key tidak pernah di-add otomatis. Kunci yang diharapkan dibaca dari:
  1. env var VPS_KNOWN_HOSTS (path ke file known_hosts yang sudah dipin)
  2. ~/.ssh/known_hosts

Kalau keduanya tidak ada, koneksi ditolak.
"""
import os
from pathlib import Path

import paramiko


def known_hosts_path():
    env_path = os.environ.get("VPS_KNOWN_HOSTS")
    if env_path:
        path = Path(env_path)
        if not path.exists():
            raise SystemExit(f"VPS_KNOWN_HOSTS menunjuk file yang tidak ada: {path}")
        return str(path)
    default = Path.home() / ".ssh" / "known_hosts"
    if not default.exists():
        raise SystemExit(
            "known_hosts tidak ditemukan. Buat file known_hosts yang sudah dipin "
            "(ssh-keyscan -H <host> > known_hosts) lalu set VPS_KNOWN_HOSTS atau "
            "taruh di ~/.ssh/known_hosts."
        )
    return str(default)


def connect(host, user, password, timeout=30):
    client = paramiko.SSHClient()
    client.load_host_keys(known_hosts_path())
    client.set_missing_host_key_policy(paramiko.RejectPolicy())
    client.connect(
        host,
        username=user,
        password=password,
        timeout=timeout,
        banner_timeout=timeout,
        auth_timeout=timeout,
    )
    return client
