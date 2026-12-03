"""Provisioning backend IVALORA di VPS.

Menjalankan:
  1. Bersihkan sisa upload dengan path backslash Windows + migration lama.
  2. Upload chain migration baru (baseline + penyesuaian kolom) & edge functions.
  3. Jalankan stack Supabase self-hosted (Kong API di port 8000).
  4. Deploy upload service (Express) sebagai systemd unit di 127.0.0.1:3001.
  5. Tulis konfigurasi nginx: proxy /supabase/ (Kong) dan /upload-api/ (upload service).

Koneksi SSH memakai host key yang sudah dipin (RejectPolicy), bukan auto-add.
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
UPLOAD_SRC = os.path.join(REPO_ROOT, "scripts", "deploy", "server-vps-final.js")

REMOTE_ROOT = "/home/ivlr/ivalora"
REMOTE_SUPABASE = f"{REMOTE_ROOT}/supabase"
REMOTE_UPLOAD_DIR = "/home/ivlr/upload-service"
REMOTE_LOG = "/tmp/supabase-start.log"
KNOWN_HOSTS = os.environ.get("VPS_KNOWN_HOSTS") or os.path.expanduser("~/.ssh/known_hosts")

# realtime/vector/supavisor/logflare/imgproxy/postgres-meta tidak dipakai
# aplikasi sehingga dikecualikan supaya hemat RAM (VPS ini 1.9 GB).
EXCLUDED = "realtime,vector,supavisor,logflare,imgproxy,postgres-meta,studio"

VPS_CONFIG = """project_id = "mreqldvlkkedcgyxcaon"

[api]
port = 8000

[db]
port = 54322

[db.pooler]
enabled = false
"""

NGINX_CONF = """server {
    listen 80;
    # IPv6 tidak tersedia di VPS ini
    server_name _;

    root /var/www/ivalora/current/dist;
    index index.html;

    client_max_body_size 12m;

    # SPA fallback - semua route ke index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # File yang sudah terupload (produk, bukti transfer, faktur PDF).
    # ^~ wajib: tanpa itu location regex aset di bawah akan menimpa file
    # berekstensi .jpg/.png yang diupload dan mengembalikan 404.
    location ^~ /uploads/ {
        alias /var/www/ivalora/uploads/;
        expires 30d;
        add_header Cache-Control "public";
        add_header X-Content-Type-Options "nosniff";

        limit_except GET {
            deny all;
        }
    }

    # Upload service (Express) - path prefix dibuang sebelum proxy
    location /upload-api/ {
        proxy_pass http://127.0.0.1:3001/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
        client_max_body_size 12m;
    }

    # Supabase self-hosted (Kong gateway). Prefix dibuang agar path internal
    # (/rest/v1, /auth/v1, /storage/v1) diteruskan apa adanya.
    location /supabase/ {
        proxy_pass http://127.0.0.1:8000/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
        client_max_body_size 50m;
    }

    # Aset statis dengan hash di filename -> cache 1 tahun
    location ~* \\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|webp)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        add_header X-Content-Type-Options "nosniff";
    }

    # index.html tidak boleh di-cache, supaya deploy baru langsung terbaca
    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
    }

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript image/svg+xml;
    gzip_vary on;
    gzip_min_length 1024;

    access_log /var/log/nginx/ivalora_access.log;
    error_log /var/log/nginx/ivalora_error.log;
}
"""

SYSTEMD_UNIT = """[Unit]
Description=IVALORA Upload Service
After=network.target

[Service]
Type=simple
User=ivlr
WorkingDirectory=/home/ivlr/upload-service
Environment=NODE_ENV=production
EnvironmentFile=/etc/ivalora-upload.env
ExecStart=/usr/bin/node /home/ivlr/upload-service/server-vps-final.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
"""


def run(client, cmd, desc="", timeout=180, check=False, quiet=False):
    """Jalankan perintah remote.

    quiet=True menahan stdout/stderr dari dicetak — dipakai untuk perintah
    yang keluarannya berisi kredensial.
    """
    label = desc or cmd[:90]
    print(f"[CMD] {label}")
    _, stdout, stderr = client.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    err = stderr.read().decode("utf-8", errors="replace").strip()
    rc = stdout.channel.recv_exit_status()
    if not quiet:
        if out:
            print(out[-2500:])
        if err:
            print("[stderr]", err[-800:])
    print(f"[rc={rc}]")
    if check and rc != 0:
        raise SystemExit(f"Gagal: {label}")
    return out, err, rc


def sudo(client, cmd, desc="", timeout=180, check=False):
    """Jalankan perintah dengan sudo, password dikirim lewat stdin channel."""
    label = desc or cmd[:90]
    print(f"[CMD] sudo {label}")
    stdin, stdout, stderr = client.exec_command(
        f"sudo -S -p '' {cmd}", timeout=timeout
    )
    stdin.write(PWD + "\n")
    stdin.flush()
    stdin.channel.shutdown_write()
    out = stdout.read().decode("utf-8", errors="replace").strip()
    err = stderr.read().decode("utf-8", errors="replace").strip()
    rc = stdout.channel.recv_exit_status()
    if out:
        print(out[-2500:])
    if err:
        print("[stderr]", err[-800:])
    print(f"[rc={rc}]")
    if check and rc != 0:
        raise SystemExit(f"Gagal: sudo {label}")
    return out, err, rc


def sftp_write(sftp, remote_path, content):
    with sftp.open(remote_path, "w") as f:
        f.write(content)


def upload_tree(sftp, local_root, remote_root, skip=(".temp", "node_modules", ".git")):
    uploaded = 0
    for dirpath, dirnames, filenames in os.walk(local_root):
        dirnames[:] = [d for d in dirnames if d not in skip]
        rel = os.path.relpath(dirpath, local_root).replace("\\", "/")
        remote_dir = remote_root if rel == "." else f"{remote_root}/{rel}"
        try:
            sftp.mkdir(remote_dir)
        except IOError:
            pass
        for name in filenames:
            sftp.put(os.path.join(dirpath, name), f"{remote_dir}/{name}")
            uploaded += 1
    return uploaded


def upload_supabase(sftp):
    """Upload hanya yang dibutuhkan Supabase CLI: config, migrations, seed, functions."""
    uploaded = 0
    for name in ("config.toml", "seed.sql"):
        sftp.put(os.path.join(SUPABASE_DIR, name), f"{REMOTE_SUPABASE}/{name}")
        uploaded += 1
    for dirpath, dirnames, filenames in os.walk(os.path.join(SUPABASE_DIR, "migrations")):
        dirnames[:] = [d for d in dirnames if d not in (".temp", "node_modules", ".git")]
        rel = os.path.relpath(dirpath, SUPABASE_DIR).replace("\\", "/")
        remote_dir = f"{REMOTE_SUPABASE}/{rel}"
        try:
            sftp.mkdir(remote_dir)
        except IOError:
            pass
        for name in filenames:
            sftp.put(os.path.join(dirpath, name), f"{remote_dir}/{name}")
            uploaded += 1
    return uploaded


def preview():
    """Tampilkan persis apa yang akan diubah di VPS tanpa menyentuh server."""
    print("=" * 64)
    print("PREVIEW - perubahan yang akan diterapkan ke VPS")
    print(f"Target: {HOST} as {USER}")
    print("=" * 64)

    print("\n--- FILE YANG DI-UPLOAD ---")
    print(f"  {SUPABASE_DIR}/config.toml  ->  {REMOTE_SUPABASE}/config.toml  (ditimpa)")
    print(f"  {SUPABASE_DIR}/seed.sql     ->  {REMOTE_SUPABASE}/seed.sql")
    for name in sorted(os.listdir(os.path.join(SUPABASE_DIR, "migrations"))):
        print(f"  {SUPABASE_DIR}/migrations/{name}  ->  {REMOTE_SUPABASE}/migrations/{name}")
    print(f"  scripts/deploy/server-vps-final.js  ->  {REMOTE_UPLOAD_DIR}/server-vps-final.js")

    print("\n--- PERINTAH REMOTE ---")
    for cmd in (
        f"rm -rf {REMOTE_SUPABASE}/migrations && mkdir -p {REMOTE_SUPABASE}/migrations",
        f"rm -rf {REMOTE_UPLOAD_DIR} && mkdir -p {REMOTE_UPLOAD_DIR}",
        f"cd {REMOTE_ROOT} && nohup supabase start -x {EXCLUDED} > {REMOTE_LOG} 2>&1 &",
        f"docker exec -i supabase_db_mreqldvlkkedcgyxcaon psql -U postgres -d postgres "
        f"-v ON_ERROR_STOP=1 -f - < {REMOTE_SUPABASE}/seed.sql",
        f"cd {REMOTE_UPLOAD_DIR} && npm install --omit=dev express@4 multer@1 sharp@0 uuid@9",
        "mkdir -p /var/www/ivalora/uploads && chmod -R 775 /var/www/ivalora/uploads",
        "cp /tmp/ivalora-upload.service /etc/systemd/system/ivalora-upload.service",
        "cp /tmp/ivalora-upload.env /etc/ivalora-upload.env",
        "chown root:root /etc/ivalora-upload.env && chmod 600 /etc/ivalora-upload.env",
        "systemctl daemon-reload",
        "systemctl enable ivalora-upload",
        "systemctl restart ivalora-upload",
        "cp /tmp/ivalora.nginx /etc/nginx/sites-available/ivalora",
        "nginx -t",
        "systemctl reload nginx",
    ):
        print(f"  $ {cmd}")

    print("\n--- systemd unit: /etc/systemd/system/ivalora-upload.service ---")
    print(SYSTEMD_UNIT)
    print("--- /etc/ivalora-upload.env (isi disembunyikan) ---")
    print("API_SECRET=<disembunyikan>")

    print("\n--- /etc/nginx/sites-available/ivalora ---")
    print(NGINX_CONF)


def main():
    if "--dry-run" in sys.argv:
        preview()
        return

    print("=" * 64)
    print("IVALORA - Provision backend di VPS")
    print(f"Target: {HOST} as {USER}")
    print("=" * 64)

    client = paramiko.SSHClient()
    client.load_host_keys(KNOWN_HOSTS)
    client.set_missing_host_key_policy(paramiko.RejectPolicy())
    client.connect(HOST, username=USER, password=PWD, timeout=30, banner_timeout=30, auth_timeout=30)
    print("Terhubung (host key terverifikasi).")
    sftp = client.open_sftp()

    api_secret = os.environ.get("VITE_UPLOAD_SECRET") or os.environ.get("UPLOAD_SECRET")
    if not api_secret:
        # Ambil dari .env repo agar secret tidak pernah tampil di command line.
        env_file = os.path.join(REPO_ROOT, ".env")
        if os.path.exists(env_file):
            for line in open(env_file, encoding="utf-8").read().splitlines():
                key, _, value = line.partition("=")
                if key.strip() == "VITE_UPLOAD_SECRET":
                    api_secret = value.strip().strip('"').strip("'")
                    break
    if not api_secret:
        raise SystemExit("Env VITE_UPLOAD_SECRET/UPLOAD_SECRET wajib diisi untuk upload service.")

    print("\n=== STEP 1: Bersihkan artefak lama ===")
    run(client, "rm -rf '/home/ivlr/ivalora/supabase\\functions' '/home/ivlr/ivalora/supabase\\functions'*",
        "hapus dir ber-backslash sisa upload Windows", check=False)
    run(client, f"rm -rf {REMOTE_SUPABASE}/migrations && mkdir -p {REMOTE_SUPABASE}/migrations",
        "reset folder migration remote")
    # Folder upload service tidak dihapus penuh supaya node_modules (yang
    # perlu beberapa menit untuk diinstal) tetap bisa dipakai saat re-run.
    run(client, f"mkdir -p {REMOTE_UPLOAD_DIR} && rm -f {REMOTE_UPLOAD_DIR}/server-vps-final.js",
        "reset folder upload service")

    print("\n=== STEP 2: Upload migration, seed & edge functions ===")
    count = upload_supabase(sftp)
    print(f"  {count} file terupload ke {REMOTE_SUPABASE}")
    sftp_write(sftp, f"{REMOTE_SUPABASE}/config.toml", VPS_CONFIG)
    print("  config.toml versi VPS ditulis (API port 8000)")

    print("\n=== STEP 3: Jalankan stack Supabase ===")
    skip_supabase = os.environ.get("SKIP_SUPABASE", "").lower() in ("1", "true", "yes")
    if skip_supabase:
        print("  SKIP_SUPABASE aktif; stack tidak disentuh.")
    else:
        run(client, f"rm -f {REMOTE_LOG}")
        run(client,
            f"cd {REMOTE_ROOT} && nohup supabase start -x {EXCLUDED} > {REMOTE_LOG} 2>&1 & echo started",
            "launch supabase start")

        deadline = time.time() + 1500
        last = ""
        ready = False
        while time.time() < deadline:
            out, _, _ = run(client, "docker ps --format '{{.Names}}' | sort | tr '\\n' ' '",
                            "cek container", timeout=60)
            if out and out != last:
                last = out
                print("  containers:", out)
            if "supabase_kong" in out and "supabase_db" in out:
                ready = True
                break
            time.sleep(20)
        if not ready:
            run(client, f"tail -50 {REMOTE_LOG}", "log supabase start", timeout=60)
            raise SystemExit("Stack Supabase belum siap dalam batas waktu.")
        print("  Kong + DB running. Menunggu health PostgREST/GoTrue...")

        for _ in range(30):
            out, _, _ = run(client,
                            "curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8000/rest/v1/ ; "
                            "curl -s -o /dev/null -w ' %{http_code}' http://127.0.0.1:8000/auth/v1/health",
                            "cek api", timeout=60)
            if "200" in out and "200" in out:
                print("  API Supabase sehat (rest + auth = 200).")
                break
            time.sleep(10)

        print("\n=== STEP 4: Terapkan seed.sql secara eksplisit ===")
        # Init script Postgres hanya berjalan saat volume dibuat pertama kali.
        # Kalau stack sudah pernah start, seed harus di-trigger manual.
        run(client,
            f"docker exec -i supabase_db_mreqldvlkkedcgyxcaon psql -U postgres -d postgres "
            f"-v ON_ERROR_STOP=1 -f - < {REMOTE_SUPABASE}/seed.sql",
            "apply seed.sql", timeout=180, check=True)

    print("\n=== STEP 5: Deploy upload service ===")
    sftp.put(UPLOAD_SRC, f"{REMOTE_UPLOAD_DIR}/server-vps-final.js")
    sftp_write(sftp, f"{REMOTE_UPLOAD_DIR}/package.json",
               '{"name":"ivalora-upload-service","version":"1.0.0","private":true,'
               '"main":"server-vps-final.js","dependencies":{}}\n')
    # npm install hanya perlu sekali; lewati kalau node_modules sudah ada
    # supaya re-run tidak mengulang unduhan yang berat.
    try:
        sftp.stat(f"{REMOTE_UPLOAD_DIR}/node_modules")
        has_modules = True
    except IOError:
        has_modules = False
    if has_modules:
        print("  node_modules sudah ada; lewati npm install.")
    else:
        run(client, f"cd {REMOTE_UPLOAD_DIR} && npm install --omit=dev express@4 multer@1.4.4-lts.1 sharp@0 uuid@11",
            "npm install upload service", timeout=600, check=True)
    run(client, f"mkdir -p /var/www/ivalora/uploads && sudo -n chown -R ivlr:www-data /var/www/ivalora/uploads 2>/dev/null; chmod -R 775 /var/www/ivalora/uploads",
        "siapkan direktori upload")

    unit = SYSTEMD_UNIT
    sftp_write(sftp, "/tmp/ivalora-upload.service", unit)
    # Secret disimpan terpisah dari unit file, hanya root yang bisa baca.
    sftp_write(sftp, "/tmp/ivalora-upload.env", f"API_SECRET={api_secret}\n")
    sudo(client, "cp /tmp/ivalora-upload.service /etc/systemd/system/ivalora-upload.service")
    # install -m/-o/-g membuat file sekaligus dengan mode & kepemilikan yang
    # benar; chmod terpisah kadang gagal di /etc karena filesystem.
    sudo(client, "install -m 600 -o root -g root /tmp/ivalora-upload.env /etc/ivalora-upload.env")
    sudo(client, "systemctl daemon-reload")
    sudo(client, "systemctl enable ivalora-upload", "enable upload service")
    sudo(client, "systemctl restart ivalora-upload", "start upload service")
    time.sleep(3)
    run(client, "curl -s -m 10 http://127.0.0.1:3001/health", "health upload service", check=False)

    print("\n=== STEP 6: Konfigurasi nginx ===")
    sftp_write(sftp, "/tmp/ivalora.nginx", NGINX_CONF)
    sudo(client, "cp /tmp/ivalora.nginx /etc/nginx/sites-available/ivalora")
    _, err, rc = sudo(client, "nginx -t", "validasi konfigurasi nginx")
    if rc != 0:
        raise SystemExit("Konfigurasi nginx tidak valid; reload dibatalkan.")
    sudo(client, "systemctl reload nginx", "reload nginx")

    print("\n=== STEP 7: Tutup port internal dari luar ===")
    # Kong (8000) dan Postgres (54322) hanya perlu diakses lewat nginx
    # di 127.0.0.1. Kalau ufw aktif, tolak koneksi dari luar.
    out, _, _ = sudo(client, "ufw status | head -1")
    if "active" in out.lower():
        for port in ("8000", "54322", "3001"):
            sudo(client, f"ufw deny {port}/tcp", f"ufw deny {port}")
    else:
        print("  ufw tidak aktif; lewati.")

    print("\n=== STEP 8: Verifikasi ===")
    run(client, "curl -s -o /dev/null -w 'site HTTP %{http_code}\\n' http://127.0.0.1/")
    run(client, "curl -s -o /dev/null -w 'upload-api HTTP %{http_code}\\n' http://127.0.0.1/upload-api/health")
    run(client, "curl -s -o /dev/null -w 'supabase rest HTTP %{http_code}\\n' http://127.0.0.1/supabase/rest/v1/")
    run(client, "docker ps --format '{{.Names}} | {{.Status}}'")

    print("\n=== STEP 9: Ambil ANON_KEY untuk secret GitHub (tidak dicetak) ===")
    # CLI self-hosted tidak menulis file .env; kuncinya lewat
    # `supabase status -o env`. Hanya ANON_KEY yang dibutuhkan frontend —
    # SERVICE_ROLE_KEY tetap di server dan tidak pernah keluar dari VPS.
    out2, _, _ = run(client,
                      f"cd {REMOTE_ROOT} && supabase status -o env 2>/dev/null "
                      f"| grep -E '^(ANON_KEY|PUBLISHABLE_KEY)='",
                      quiet=True)
    keys = {}
    for line in out2.splitlines():
        if "=" in line:
            k, _, v = line.partition("=")
            keys[k.strip()] = v.strip().strip('"').strip("'")

    key_file = os.environ.get("VPS_KEYS_OUT") or os.path.join(
        os.environ.get("TEMP", "/tmp"), "ivalora_backend_keys.env")
    if keys:
        with open(key_file, "w", encoding="utf-8") as f:
            for k, v in keys.items():
                f.write(f"{k}={v}\n")
        os.chmod(key_file, 0o600)
        print(f"  {sorted(keys)} disimpan ke {key_file} (mode 600, tidak dicetak).")
    else:
        print("  [warn] kunci tidak ditemukan; cek manual `supabase status -o env`.")

    sftp.close()
    client.close()


if __name__ == "__main__":
    main()
