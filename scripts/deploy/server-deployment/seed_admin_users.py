"""Buat akun admin di stack Supabase VPS + lengkapi profile/role/branch.

Dijalankan sepenuhnya di VPS (curl ke API lokal + psql ke container DB),
sehingga kunci service-role tidak pernah keluar dari server.
Password mengikuti dokumentasi repo (admin123).
"""
import io
import os
import sys

sys.stdout = open(sys.stdout.fileno(), "w", encoding="utf-8", errors="replace", closefd=False)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vps_credentials import load_vps_credentials
from ssh_client import connect as ssh_connect

HOST, USER, PWD = load_vps_credentials()

REMOTE_ROOT = "/home/ivlr/ivalora"
REMOTE_CONTAINER = "supabase_db_mreqldvlkkedcgyxcaon"
API = "http://127.0.0.1:8000"

SCRIPT = r'''set -e
ROOT="{root}"
CONTAINER="{container}"
API="{api}"

KEY=$(grep -E '^(SERVICE_ROLE_KEY|SECRET_KEY)=' "$ROOT/supabase/.env" | head -1 | cut -d= -f2- | tr -d '"'"'"' ')
if [ -z "$KEY" ]; then
  echo "SERVICE_ROLE_KEY tidak ditemukan di $ROOT/supabase/.env"; exit 1
fi

ensure_user() {{
  EMAIL="$1"; NAME="$2"; ROLE="$3"; PASSWORD="$4"
  BODY=$(printf '{{"email":"%s","password":"%s","email_confirm":true,"user_metadata":{{"full_name":"%s"}}}}' "$EMAIL" "$PASSWORD" "$NAME")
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
    echo "user $EMAIL dibuat (id=$UID)"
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

ensure_user "bliaditdev@gmail.com" "Admin Ivalora" "super_admin" "admin123"
ensure_user "portodit@gmail.com" "Karyawan Eastern Park" "employee" "admin123"
'''


def main():
    script = SCRIPT.format(root=REMOTE_ROOT, container=REMOTE_CONTAINER, api=API)
    client = ssh_connect(HOST, USER, PWD)
    sftp = client.open_sftp()
    with sftp.open("/tmp/seed-admin-users.sh", "w") as f:
        f.write(script)
    sftp.close()

    print("=== Menjalankan seed akun admin di VPS ===")
    _, so, se = client.exec_command("bash /tmp/seed-admin-users.sh", timeout=300)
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
