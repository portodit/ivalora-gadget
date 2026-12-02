"""Jalankan stack Supabase self-hosted di VPS sebagai proses background.

`supabase start` butuh 5-15 menit (tarik image Docker + init Postgres) sehingga
dijalankan lewat nohup di server dan lognya dipantau terpisah. Script ini hanya
menyiapkan file, lalu memicu start + menunggu container siap.
"""
import io
import os
import sys
import time

sys.stdout = open(sys.stdout.fileno(), "w", encoding="utf-8", errors="replace", closefd=False)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vps_credentials import load_vps_credentials

try:
    import paramiko
except ImportError:
    import subprocess

    subprocess.check_call([sys.executable, "-m", "pip", "install", "paramiko"])
    import paramiko

HOST, USER, PWD = load_vps_credentials()

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
SUPABASE_DIR = os.path.join(REPO_ROOT, "supabase")
REMOTE_ROOT = "/home/ivlr/ivalora"
REMOTE_SUPABASE = f"{REMOTE_ROOT}/supabase"
REMOTE_LOG = "/tmp/supabase-start.log"

# realtime/vector/supavisor/logflare/imgproxy/postgres-meta tidak dipakai
# aplikasi sehingga dikecualikan supaya hemat RAM (VPS ini 1.9 GB).
# studio/dashboard juga dimatikan karena hanya untuk inspeksi.
EXCLUDED = "realtime,vector,supavisor,logflare,imgproxy,postgres-meta,studio"

# Config khusus VPS. Config di repo memakai port Windows-spesifik dan section
# `inbucket` yang sudah dihapus di CLI 3.4.0, jadi di-version ulang di sini.
# API (Kong) expose di port 8000.
VPS_CONFIG = """project_id = "mreqldvlkkedcgyxcaon"

[api]
port = 8000

[db]
port = 54322

[db.pooler]
enabled = false
"""

# Timeout untuk menunggu container siap (detik).
READY_TIMEOUT = int(os.environ.get("SUPABASE_READY_TIMEOUT", "1500"))


def shell_quote(cmd):
    return "'" + cmd.replace("'", "'\\''") + "'"


def run(client, cmd, desc="", timeout=120, check=False):
    label = desc or cmd[:90]
    print(f"[CMD] {label}")
    _, stdout, stderr = client.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    err = stderr.read().decode("utf-8", errors="replace").strip()
    rc = stdout.channel.recv_exit_status()
    if out:
        print(out[-2000:])
    if err:
        print("[stderr]", err[-800:])
    print(f"[rc={rc}]")
    if check and rc != 0:
        raise SystemExit(f"Gagal: {label}")
    return out, err, rc


def upload_tree(sftp, local_root, remote_root, skip=(".temp", "node_modules", ".git")):
    uploaded = 0
    for dirpath, dirnames, filenames in os.walk(local_root):
        dirnames[:] = [d for d in dirnames if d not in skip]
        rel = os.path.relpath(dirpath, local_root)
        # path harus forward-slash; os.path.join di Windows memakai backslash
        rel = rel.replace("\\", "/")
        remote_dir = remote_root if rel == "." else f"{remote_root}/{rel}"
        try:
            sftp.mkdir(remote_dir)
        except IOError:
            pass
        for name in filenames:
            local_path = os.path.join(dirpath, name)
            remote_path = f"{remote_dir}/{name}"
            sftp.put(local_path, remote_path)
            uploaded += 1
    return uploaded


def mkdir_p(client, path):
    """Buat direktori bertingkat (SFTP mkdir hanya satu level)."""
    run(client, f"mkdir -p '{path}'", f"mkdir {path}")


def main():
    print("=" * 64)
    print("IVALORA - Start Supabase self-hosted (background)")
    print(f"Target: {HOST} as {USER}")
    print("=" * 64)

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, password=PWD, timeout=30, banner_timeout=30, auth_timeout=30)
    print("Terhubung.")
    sftp = client.open_sftp()

    print("\n=== STEP 1: Upload konfigurasi supabase ===")
    run(client, f"mkdir -p {REMOTE_ROOT}", "siapkan direktori remote")
    # SFTP mkdir hanya satu level, jadi semua direktori turunan dibuat dulu.
    for rel in ("", "/migrations", "/functions"):
        mkdir_p(client, f"{REMOTE_SUPABASE}{rel}")
    for fname in os.listdir(os.path.join(SUPABASE_DIR, "functions")):
        fdir = os.path.join(SUPABASE_DIR, "functions", fname)
        if os.path.isdir(fdir):
            mkdir_p(client, f"{REMOTE_SUPABASE}/functions/{fname}")
    count = upload_tree(sftp, SUPABASE_DIR, REMOTE_SUPABASE)
    print(f"  {count} file terupload ke {REMOTE_SUPABASE}")

    # Config khusus VPS menimpa config repo (port + section inbucket).
    with sftp.open(f"{REMOTE_SUPABASE}/config.toml", "w") as f:
        f.write(VPS_CONFIG)
    print(f"  config.toml versi VPS ditulis (API port 8000)")

    # Container akan dijalankan sebagai root via sudo (user ivlr belum punya
    # group docker pada sesi SSH ini).
    print("\n=== STEP 2: Trigger 'supabase start' di background ===")
    start_cmd = (
        f"cd {REMOTE_ROOT} && "
        f"nohup supabase start -x {EXCLUDED} > {REMOTE_LOG} 2>&1 & "
        f"echo started_pid=$!"
    )
    run(client, start_cmd, "launch supabase start")

    print("\n=== STEP 3: Tunggu container siap ===")
    deadline = time.time() + READY_TIMEOUT
    last = ""
    while time.time() < deadline:
        _, out, _ = run(
            client,
            "docker ps --format '{{.Names}}' | sort | tr '\\n' ' '",
            "cek container",
            timeout=60,
        )
        if out and out != last:
            last = out
            print("  containers:", out)
        if "supabase_kong" in out and "supabase_db" in out:
            print("  Kong + DB sudah running.")
            break
        time.sleep(20)
    else:
        print("WARN: container belum lengkap dalam batas waktu.")

    print("\n=== STEP 4: Log supabase start ===")
    run(client, f"tail -40 {REMOTE_LOG}", "tail log", timeout=60)

    print("\n=== STEP 5: Status ===")
    run(client, "docker ps --format '{{.Names}} | {{.Status}} | {{.Ports}}'", "daftar container", timeout=60)
    run(client, f"cd {REMOTE_ROOT} && supabase status 2>&1 | head -30", "supabase status", timeout=120)

    sftp.close()
    client.close()


if __name__ == "__main__":
    main()
