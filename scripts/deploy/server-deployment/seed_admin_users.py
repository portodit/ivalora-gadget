"""Buat akun admin di stack Supabase VPS + lengkapi profile/role/branch.

Dijalankan sepenuhnya di VPS (curl ke API lokal + psql ke container DB),
sehingga kunci service-role tidak pernah keluar dari server.

Password admin diambil dari env var ADMIN_PASSWORD (GitHub secret), tidak
di-hardcode di repo.
"""
import io
import os
import sys

sys.stdout = open(sys.stdout.fileno(), "w", encoding="utf-8", errors="replace", closefd=False)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vps_credentials import load_vps_credentials
from ssh_client import connect as ssh_connect

HOST, USER, PWD = load_vps_credentials()

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
REMOTE_ROOT = "/home/ivlr/ivalora"
REMOTE_CONTAINER = "supabase_db_mreqldvlkkedcgyxcaon"
REMOTE_SCRIPT = "/tmp/seed-admin-users.sh"
REMOTE_PASS_FILE = "/tmp/admin-pass.env"
API = "http://127.0.0.1:8000"

# Email, nama, dan role memang hardcode (identitas aplikasi, bukan rahasia).
# Password dikirim lewat env var.
ACCOUNTS = [
    ("bliaditdev@gmail.com", "Admin Ivalora", "super_admin"),
    ("portodit@gmail.com", "Karyawan Eastern Park", "employee"),
]

SCRIPT = r'''set -e
ROOT="{root}"
CONTAINER="{container}"
API="{api}"
ADMIN_PASSWORD="$ADMIN_PASSWORD"

KEY=$(cd "$ROOT" && supabase status -o env 2>/dev/null | grep -E '^SERVICE_ROLE_KEY=' | head -1 | cut -d= -f2- | tr -d '"'"'"' ')
if [ -z "$KEY" ]; then
  echo "SERVICE_ROLE_KEY tidak ditemukan via 'supabase status -o env'"; exit 1
fi

ensure_user() {{
  EMAIL="$1"; NAME="$2"; ROLE="$3"
  BODY=$(printf '{{"email":"%s","password":"%s","email_confirm":true,"user_metadata":{{"full_name":"%s"}}}}' "$EMAIL" "$ADMIN_PASSWORD" "$NAME")
  RESP=$(curl -s -X POST "$API/auth/v1/admin/users" \
    -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
    -H "Content-Type: application/json" -d "$BODY")
  UID=$(printf '%s' "$RESP" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
  if [ -z "$UID" ]; then
    echo "gagal buat user $EMAIL: $RESP"
    UID=$(curl -s -G "$API/auth/v1/admin/users" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
      --data-urlencode "email=$EMAIL" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p' | head -1)
    if [ -z "$UID" ]; then echo "user $EMAIL tidak ditemukan"; exit 1; fi
    curl -s -X PUT "$API/auth/v1/admin/users/$UID" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
      -H "Content-Type: application/json" -d "$BODY" > /dev/null
    echo "user $EMAIL sudah ada, password direset"
  else
    echo "user $EMAIL dibuat"
  fi

  docker exec -i "$CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
INSERT INTO public.user_profiles (id, email, full_name, status)
VALUES ('$UID', '$EMAIL', '$NAME', 'active')
ON CONFLICT (id) DO UPDATE
  SET status = 'active', full_name = EXCLUDED.full_name, email = EXCLUDED.email, updated_at = now();
INSERT INTO public.user_roles (user_id, role) VALUES ('$UID', '$ROLE') ON CONFLICT DO NOTHING;
INSERT INTO public.user_branches (user_id, branch_id, is_default)
SELECT '$UID', id, true FROM public.branches ORDER BY id LIMIT 1 ON CONFLICT DO NOTHING;
SQL
}}

ensure_user "{email0}" "{name0}" "{role0}"
ensure_user "{email1}" "{name1}" "{role1}"
'''


def main():
    admin_password = os.environ.get("ADMIN_PASSWORD")
    if not admin_password:
        # Ambil dari .env repo (gitignored) supaya nilainya tidak pernah
        # muncul di command line maupun transcript.
        env_file = os.path.join(REPO_ROOT, ".env")
        if os.path.exists(env_file):
            for line in open(env_file, encoding="utf-8").read().splitlines():
                key, _, value = line.partition("=")
                if key.strip() == "ADMIN_PASSWORD":
                    admin_password = value.strip().strip('"').strip("'")
                    break
    if not admin_password:
        raise SystemExit(
            "Env ADMIN_PASSWORD wajib diisi (GitHub secret atau .env lokal, jangan di repo)."
        )

    script = SCRIPT.format(
        root=REMOTE_ROOT, container=REMOTE_CONTAINER, api=API,
        email0=ACCOUNTS[0][0], name0=ACCOUNTS[0][1], role0=ACCOUNTS[0][2],
        email1=ACCOUNTS[1][0], name1=ACCOUNTS[1][1], role1=ACCOUNTS[1][2],
    )
    client = ssh_connect(HOST, USER, PWD)
    sftp = client.open_sftp()
    with sftp.open(REMOTE_SCRIPT, "w") as f:
        f.write(script)
    # Password dikirim lewat file terpisah agar tidak muncul di process list.
    with sftp.open(REMOTE_PASS_FILE, "w") as f:
        f.write(f"ADMIN_PASSWORD='{admin_password}'\n")
    sftp.close()
    client.exec_command(f"chmod 600 {REMOTE_PASS_FILE}")[1].channel.recv_exit_status()

    print("=== Menjalankan seed akun admin di VPS ===")
    _, so, se = client.exec_command(
        f"set -a; . {REMOTE_PASS_FILE}; set +a; bash {REMOTE_SCRIPT}; rm -f {REMOTE_PASS_FILE}",
        timeout=300)
    out = so.read().decode("utf-8", errors="replace").strip()
    err = se.read().decode("utf-8", errors="replace").strip()
    rc = so.channel.recv_exit_status()
    print(out)
    if err:
        print("[stderr]", err[-800:])
    print(f"[rc={rc}]")

    print("\n=== Verifikasi ===")
    _, so, _ = client.exec_command(
        f"docker exec {REMOTE_CONTAINER} psql -U postgres -d postgres -tAc "
        f"\"select u.email||' | '||coalesce(p.full_name,'-')||' | '||coalesce(r.role,'-') "
        f"from public.user_profiles u left join public.user_roles r on r.user_id=u.id order by u.email\"",
        timeout=120)
    print(so.read().decode("utf-8", errors="replace").strip())
    client.close()


if __name__ == "__main__":
    main()
