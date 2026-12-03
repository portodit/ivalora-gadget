"""Salin data bisnis dari DB Supabase lokal ke DB VPS.

Hanya tabel public yang berisi data referensi/produk yang ikut. Akun auth
dibuat terpisah lewat GoTrue admin API (lihat seed_admin_users.py) sehingga
hash password tidak pernah keluar dari mesin lokal.

Urutan insert mengikuti dependensi FK.
"""
import io
import os
import subprocess
import sys

sys.stdout = open(sys.stdout.fileno(), "w", encoding="utf-8", errors="replace", closefd=False)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vps_credentials import load_vps_credentials
from ssh_client import connect as ssh_connect

import paramiko

HOST, USER, PWD = load_vps_credentials()

LOCAL_CONTAINER = "supabase_db_mreqldvlkkedcgyxcaon"
REMOTE_CONTAINER = "supabase_db_mreqldvlkkedcgyxcaon"
REMOTE_SQL = "/tmp/ivalora-data.sql"

# Urutan mengikuti dependensi FK (parents lebih dulu).
# branches di-seed lewat supabase/seed.sql, tabel user di-seed lewat GoTrue
# admin API (UUID auth di VPS berbeda dari DB development), jadi keduanya
# tidak ikut disalin.
TABLES = [
    "suppliers",
    "master_products",
    "stock_units",
    "catalog_products",
    "payment_methods",
    "warranty_labels",
    "bonus_items",
    "stock_status_labels",
    "shipping_settings",
]
SKIP = {"branches", "user_profiles", "user_roles", "user_branches"}


def local_tables():
    out = subprocess.run(
        ["docker", "exec", LOCAL_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-tAc",
         "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1"],
        capture_output=True, text=True, check=True).stdout
    return {t.strip() for t in out.splitlines() if t.strip()}


def dump_local(tables):
    """pg_dump --data-only --column-inserts untuk tabel yang diminta."""
    args = ["docker", "exec", LOCAL_CONTAINER, "pg_dump", "-U", "postgres", "-d", "postgres",
            "--data-only", "--column-inserts", "--no-owner", "--no-privileges"]
    for t in tables:
        args += ["--table", f"public.{t}"]
    out = subprocess.run(args, capture_output=True, text=True, check=True).stdout
    return out


def run(client, cmd, desc="", timeout=300):
    print(f"[CMD] {desc or cmd[:90]}")
    _, so, se = client.exec_command(cmd, timeout=timeout)
    out = so.read().decode("utf-8", errors="replace").strip()
    err = se.read().decode("utf-8", errors="replace").strip()
    rc = so.channel.recv_exit_status()
    if out:
        print(out[-2000:])
    if err:
        print("[stderr]", err[-600:])
    print(f"[rc={rc}]")
    return out, err, rc


def main():
    existing = local_tables()
    targets = [t for t in TABLES if t in existing]
    missing = [t for t in TABLES if t not in existing]
    print(f"Tabel yang akan disalin: {', '.join(targets)}")
    if missing:
        print(f"Tabel tidak ada (dilewati): {', '.join(missing)}")
    print(f"Dilewati (di-seed terpisah): {', '.join(sorted(SKIP))}")

    sql = dump_local(targets)
    with open(os.path.join(os.environ.get("TEMP", "/tmp"), "ivalora-data.sql"), "w", encoding="utf-8") as f:
        f.write(sql)
    n_insert = sql.count("INSERT INTO")
    print(f"\nDump lokal: {len(sql)} byte, {n_insert} statement INSERT")

    client = ssh_connect(HOST, USER, PWD)
    sftp = client.open_sftp()
    with sftp.open(REMOTE_SQL, "w") as f:
        f.write(sql)
    sftp.close()
    print(f"SQL diupload ke {REMOTE_SQL}")

    print("\n=== Cek isi tabel target di VPS ===")
    nonempty = []
    for t in targets:
        out, _, _ = run(client,
                        f"docker exec {REMOTE_CONTAINER} psql -U postgres -d postgres -tAc "
                        f"\"select count(*) from public.{t}\" 2>&1 | head -1",
                        f"count {t}", timeout=60)
        count = 0
        for token in out.split():
            if token.isdigit():
                count = int(token)
                break
        print(f"  {t}: {count} baris")
        if count:
            nonempty.append(t)

    if nonempty:
        print(f"\n=== Bersihkan tabel yang berisi data: {', '.join(nonempty)} ===")
        run(client,
            f"docker exec {REMOTE_CONTAINER} psql -U postgres -d postgres -tAc "
            f"\"TRUNCATE {', '.join('public.' + t for t in nonempty)} CASCADE\" 2>&1 | head -3",
            "truncate target", timeout=120)
    else:
        print("\n=== Semua tabel target kosong; tidak perlu truncate. ===")

    print("\n=== Restore data ke VPS ===")
    run(client,
        f"docker exec -i {REMOTE_CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < {REMOTE_SQL}",
        "restore data", timeout=600)

    print("\n=== Verifikasi ===")
    for t in targets:
        run(client,
            f"docker exec {REMOTE_CONTAINER} psql -U postgres -d postgres -tAc "
            f"\"select '{t} '||count(*) from public.{t}\" 2>&1 | head -1",
            f"verify {t}", timeout=60)

    client.close()


if __name__ == "__main__":
    main()
