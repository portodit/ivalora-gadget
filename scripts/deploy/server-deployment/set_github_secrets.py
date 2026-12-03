"""Daftarkan GitHub Actions Secrets untuk repo portodit/ivalora-gadget.

Token diambil dari git credential manager (`git credential fill`), bukan dari
command line, supaya tidak bocor ke process list.

Nilai secret dibaca dari:
  - .env.deploy.local (key=value per baris)
  - env var dengan nama yang sama
"""
import base64
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.stdout = open(sys.stdout.fileno(), "w", encoding="utf-8", errors="replace", closefd=False)

REPO = "portodit/ivalora-gadget"
API = "https://api.github.com"
ENV_FILE = Path(__file__).resolve().parents[3] / ".env.deploy.local"

try:
    from nacl import encoding, public
    from nacl.public import SealedBox
except ImportError:
    subprocess.check_call([sys.executable, "-m", "pip", "install", "pynacl"])
    from nacl import encoding, public
    from nacl.public import SealedBox


def get_github_token():
    """Token dari env var / file token, lalu fallback ke git credential manager.

    Token tidak pernah dicetak dan tidak masuk ke command line.
    """
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_PAT")
    if not token:
        token_file = os.environ.get("GH_PAT_FILE")
        if token_file and Path(token_file).exists():
            token = Path(token_file).read_text(encoding="utf-8").strip()
    if token:
        return token
    out = subprocess.run(
        ["git", "credential", "fill"],
        input="protocol=https\nhost=github.com\n\n",
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    for line in out.splitlines():
        if line.startswith("password="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("Token tidak ditemukan di git credential manager.")


def api(method, path, token, body=None, raw=False):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"{API}{path}", data=data, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    if data:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = resp.read()
            return payload if raw else (json.loads(payload) if payload else {})
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")
        raise SystemExit(f"{method} {path} -> HTTP {e.code}\n{detail}")


def load_env_file(path=None):
    values = {}
    path = path or ENV_FILE
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            values[k.strip()] = v.strip().strip('"').strip("'")
    return values


def set_secret(token, name, value):
    key = api("GET", f"/repos/{REPO}/actions/secrets/public-key", token)
    pk = public.PublicKey(key["key"], encoding.Base64Encoder())
    box = SealedBox(pk)
    enc = base64.b64encode(box.encrypt(value.encode())).decode()
    api(
        "PUT",
        f"/repos/{REPO}/actions/secrets/{name}",
        token,
        {
            "encrypted_value": enc,
            "key_id": key["key_id"],
            "visibility": "all",
        },
    )
    print(f"  OK  {name}  (len={len(value)})")


def main():
    token = get_github_token()
    me = api("GET", "/user", token)
    print(f"GitHub user: {me.get('login')}")

    root = Path(__file__).resolve().parents[3]
    env = load_env_file()
    env.update({k: v for k, v in load_env_file(root / ".env.deploy.local").items() if v})
    # Nilai VITE_* untuk production diambil dari .env.production di root repo
    # (kalau ada), menimpa nilai lain.
    env.update({k: v for k, v in load_env_file(root / ".env.production").items() if v})

    # Nilai yang diketahui dari probing server + repo.
    env.setdefault("VPS_HOST", "210.79.190.214")
    env.setdefault("VPS_USER", "ivlr")

    # Kunci API dari stack Supabase di VPS (ditulis deploy_backend.py).
    # PUBLISHABLE_KEY dipakai kalau ada, ANON_KEY sebagai cadangan.
    keys_file = Path(os.environ.get(
        "VPS_KEYS_OUT",
        os.path.join(os.environ.get("TEMP", "/tmp"), "ivalora_backend_keys.env")))
    backend_keys = load_env_file(keys_file) if keys_file.exists() else {}
    if backend_keys:
        env.setdefault("VITE_SUPABASE_ANON_KEY", backend_keys.get("ANON_KEY", ""))
        env.setdefault("VITE_SUPABASE_PUBLISHABLE_KEY",
                       backend_keys.get("PUBLISHABLE_KEY") or backend_keys.get("ANON_KEY", ""))

    # Backend production adalah Supabase self-hosted di VPS yang sama,
    # dijangkau lewat proxy nginx /supabase/.
    env["VITE_SUPABASE_URL"] = os.environ.get(
        "VPS_SUPABASE_URL", "http://210.79.190.214/supabase")
    env["VITE_UPLOAD_URL"] = os.environ.get(
        "VPS_UPLOAD_URL", "http://210.79.190.214/upload-api")
    env.setdefault("VITE_SUPABASE_PROJECT_ID", "mreqldvlkkedcgyxcaon")

    secrets = {}
    # Hanya secret yang disetujui eksplisit oleh pemilik repo.
    allowed = {"VPS_HOST", "VPS_USER", "VPS_PASS"}
    if "--all" in sys.argv:
        allowed |= {
            "VITE_SUPABASE_URL",
            "VITE_SUPABASE_ANON_KEY",
            "VITE_SUPABASE_PUBLISHABLE_KEY",
            "VITE_SUPABASE_PROJECT_ID",
            "VITE_UPLOAD_URL",
            "VITE_UPLOAD_SECRET",
        }
    for key in (
        "VPS_HOST",
        "VPS_USER",
        "VPS_PASS",
        "VITE_SUPABASE_URL",
        "VITE_SUPABASE_ANON_KEY",
        "VITE_SUPABASE_PUBLISHABLE_KEY",
        "VITE_SUPABASE_PROJECT_ID",
        "VITE_UPLOAD_URL",
        "VITE_UPLOAD_SECRET",
    ):
        if key not in allowed:
            continue
        val = os.environ.get(key) or env.get(key)
        if val:
            secrets[key] = val
        else:
            print(f"  --  {key} dilewati (tidak ditemukan)")

    print(f"\nMendaftarkan {len(secrets)} secret:")
    for name, value in secrets.items():
        set_secret(token, name, value)

    existing = api("GET", f"/repos/{REPO}/actions/secrets", token)
    names = {s["name"] for s in existing.get("secrets", [])}
    print("\nSecret terdaftar di repo:")
    for s in existing.get("secrets", []):
        print(f"  - {s['name']} (update {s['updated_at']})")

    # VPS_PASSWORD adalah duplikat dari VPS_PASS dan tidak dipakai workflow.
    if "VPS_PASSWORD" in names:
        api("DELETE", f"/repos/{REPO}/actions/secrets/VPS_PASSWORD", token)
        print("\n  OK  VPS_PASSWORD (duplikat) dihapus")


if __name__ == "__main__":
    main()
