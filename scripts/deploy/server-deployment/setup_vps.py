"""Setup VPS 210.79.190.214 untuk deployment frontend IVALORA via GitHub Actions.

Yang dilakukan:
  1. Install nginx (paket Ubuntu)
  2. Buat struktur direktori /var/www/ivalora (dist + releases + uploads)
  3. Generate SSH deploy key (Ed25519) khusus untuk GitHub Actions
  4. Tulis konfigurasi nginx: SPA fallback, cache aset, security headers, /uploads/
  5. Set release symlink -> /var/www/ivalora/current, nginx root ke current/dist
  6. Fail2ban + UFW (22/80/443), unattended-upgrades
  7. Cetak public key & private key untuk GitHub Secrets

Kredensial dibaca dari .env.deploy.local (di-gitignore) atau env var.
"""
import io
import os
import sys
import time

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vps_credentials import load_vps_credentials
from ssh_client import connect as ssh_connect

ENABLE_FIREWALL = "--enable-firewall" in sys.argv
DRY_RUN = "--dry-run" in sys.argv

try:
    import paramiko
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "paramiko"])
    import paramiko

HOST, USER, PWD = load_vps_credentials()

APP_DIR = "/var/www/ivalora"

NGINX_SITE = """server {
    listen 80;
{ipv6_line}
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

FAIL2BAN_SSHD = """[sshd]
enabled  = true
port    = ssh
filter  = sshd
logpath = /var/log/auth.log
maxretry = 5
bantime = 3600
findtime = 600
"""


def run(client, cmd, desc="", sudo=False, timeout=180, readonly=False):
    """Jalankan command. sudo=True memakai 'sudo -S' dengan password dari stdin.

    Pada mode --dry-run, command hanya dicetak dan tidak dieksekusi,
    kecuali readonly=True (perintah baca saja seperti deteksi IPv6).
    """
    label = desc or cmd[:90]
    full = f"sudo -S bash -c {_shell_quote(cmd)}" if sudo else cmd

    if DRY_RUN and not readonly:
        print(f"\n[DRY-RUN] {label}")
        print(f"    {full}")
        return "", "", 0

    print(f"\n[CMD] {label}")
    _, stdout, stderr = client.exec_command(full, timeout=timeout)
    if sudo:
        stdout.channel.sendall((PWD + "\n").encode())
    out = stdout.read().decode("utf-8", errors="replace").strip()
    err = stderr.read().decode("utf-8", errors="replace").strip()
    rc = stdout.channel.recv_exit_status()
    if out:
        print(out[:1200])
    if err:
        print("[stderr]", err[:600])
    print(f"[rc={rc}]")
    return out, err, rc


def _shell_quote(cmd):
    return "'" + cmd.replace("'", "'\\''") + "'"


def upload(client, sftp, local_path, remote_path, mode=0o644):
    """Upload file lokal via SFTP ke path remote (home user, tanpa sudo)."""
    tmp = f"/tmp/{os.path.basename(remote_path)}"
    sftp.put(local_path, tmp)
    return tmp


def write_remote(sftp, path, content):
    """Tulis konten ke file remote via SFTP. Pada dry-run hanya dicetak."""
    if DRY_RUN:
        print(f"\n[DRY-RUN] tulis file remote: {path}")
        for line in content.splitlines():
            print(f"    | {line}")
        return path
    with sftp.open(path, "w") as f:
        f.write(content)
    return path


def main():
    print("=" * 64)
    print("IVALORA GADGET - VPS Setup (frontend statis + deploy via sshpass)")
    print(f"Target: {HOST} as {USER}")
    if DRY_RUN:
        print("MODE: DRY-RUN (tidak ada perubahan yang dijalankan)")
    if ENABLE_FIREWALL:
        print("Firewall: AKTIF (UFW + fail2ban akan di-enable)")
    else:
        print("Firewall: dilewati (pakai --enable-firewall untuk mengaktifkan)")
    print("=" * 64)

    print(f"\nMenghubungkan ke {HOST}...")
    client = ssh_connect(HOST, USER, PWD)
    print("Terhubung.")

    sftp = client.open_sftp()

    # ------------------------------------------------------------------
    # STEP 0: Deteksi dukungan IPv6 (VPS lama tidak punya IPv6; listen [::] akan error)
    # ------------------------------------------------------------------
    print("\n=== STEP 0: Deteksi IPv6 ===")
    ipv6_out, _, _ = run(client, "ip -6 addr show scope global 2>/dev/null | head -5; echo '---'; cat /proc/net/if_inet6 2>/dev/null | head -3",
                         "cek dukungan IPv6", readonly=True)
    has_ipv6 = bool(ipv6_out and "if_inet6" not in ipv6_out and ipv6_out.strip() != "---")
    if has_ipv6:
        ipv6_line = "    listen [::]:80;"
        print("[INFO] IPv6 tersedia -> listen [::]:80 aktif")
    else:
        ipv6_line = "    # IPv6 tidak tersedia di VPS ini"
        print("[INFO] IPv6 tidak tersedia -> listen [::]:80 dilewati")
    nginx_site = NGINX_SITE.replace("{ipv6_line}", ipv6_line)

    # ------------------------------------------------------------------
    # STEP 1: Update paket & install nginx + fail2ban + certbot
    # ------------------------------------------------------------------
    print("\n=== STEP 1: Install nginx, fail2ban, certbot ===")
    run(client, "apt-get update -qq 2>&1 | tail -3", "apt-get update", sudo=True, timeout=300)
    run(client,
        "DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nginx fail2ban ufw certbot python3-certbot-nginx unattended-upgrades 2>&1 | tail -15",
        "install nginx/fail2ban/ufw/certbot", sudo=True, timeout=600)
    run(client, "nginx -v 2>&1; fail2ban-server --version 2>&1; ufw --version 2>&1 | head -1; certbot --version 2>&1",
        "verifikasi versi paket")

    # ------------------------------------------------------------------
    # STEP 2: Struktur direktori aplikasi
    # ------------------------------------------------------------------
    print("\n=== STEP 2: Struktur direktori aplikasi ===")
    run(client, f"mkdir -p {APP_DIR}/releases {APP_DIR}/uploads/products {APP_DIR}/uploads/proofs {APP_DIR}/uploads/documents {APP_DIR}/uploads/temp",
        "buat direktori aplikasi", sudo=True)
    run(client, f"chown -R {USER}:www-data {APP_DIR} && chmod -R 755 {APP_DIR} && chmod 777 {APP_DIR}/uploads/temp",
        "set ownership & permission", sudo=True)

    # releases/current -> symlink ke release aktif
    run(client, f"if [ ! -e {APP_DIR}/current ]; then ln -s {APP_DIR}/releases/current {APP_DIR}/current; fi; ls -la {APP_DIR}",
        "symlink release aktif", sudo=True)

    # ------------------------------------------------------------------
    # STEP 3: Pastikan login password SSH diizinkan untuk user deploy
    # (autentikasi deployment pakai password via sshpass, bukan SSH key)
    # ------------------------------------------------------------------
    print("\n=== STEP 3: Konfigurasi SSH untuk deployment ===")
    run(client, "mkdir -p ~/.ssh && chmod 700 ~/.ssh", "siapkan ~/.ssh")
    run(client, "grep -E '^(PasswordAuthentication|PubkeyAuthentication)' /etc/ssh/sshd_config 2>&1 || echo 'default (password on)'",
        "cek policy autentikasi SSH")
    run(client, "sudo -n true 2>&1; echo rc=$?", "cek sudo passwordless")

    # ------------------------------------------------------------------
    # STEP 4: Konfigurasi nginx
    # ------------------------------------------------------------------
    print("\n=== STEP 4: Konfigurasi nginx ===")
    tmp_nginx = "/tmp/ivalora_nginx.conf"
    write_remote(sftp, tmp_nginx, nginx_site)
    run(client, f"cp {tmp_nginx} /etc/nginx/sites-available/ivalora && rm -f /etc/nginx/sites-enabled/default && "
                f"ln -sf /etc/nginx/sites-available/ivalora /etc/nginx/sites-enabled/ivalora",
        "pasang konfigurasi nginx", sudo=True)

    out, err, rc = run(client, "nginx -t 2>&1", "tes konfigurasi nginx", sudo=True)
    if rc != 0:
        print("[PERINGATAN] nginx -t gagal, konfigurasi tidak di-reload.")
    else:
        run(client, "systemctl enable nginx && systemctl restart nginx", "enable & restart nginx", sudo=True)
        run(client, "systemctl is-active nginx; systemctl is-enabled nginx", "status nginx", sudo=True)

    # ------------------------------------------------------------------
    # STEP 5: Fail2ban (opsional)
    # ------------------------------------------------------------------
    if ENABLE_FIREWALL:
        print("\n=== STEP 5: Fail2ban ===")
        tmp_f2b = "/tmp/ivalora_fail2ban.conf"
        write_remote(sftp, tmp_f2b, FAIL2BAN_SSHD)
        run(client, f"cp {tmp_f2b} /etc/fail2ban/jail.d/sshd.local && systemctl enable fail2ban && systemctl restart fail2ban",
            "install jail sshd", sudo=True, timeout=120)
        time.sleep(3)
        run(client, "fail2ban-client status 2>&1 | head -5; fail2ban-client status sshd 2>&1 | head -6", "status fail2ban", sudo=True)
    else:
        print("\n=== STEP 5: Fail2ban (dilewati, paket tetap diinstal) ===")

    # ------------------------------------------------------------------
    # STEP 6: UFW firewall (opsional - bisa lock out SSH bila salah)
    # ------------------------------------------------------------------
    if ENABLE_FIREWALL:
        print("\n=== STEP 6: UFW firewall ===")
        run(client, "ufw default deny incoming 2>&1; ufw default allow outgoing 2>&1", "ufw default policy", sudo=True)
        run(client, "ufw allow 22/tcp comment 'SSH' 2>&1; ufw allow 80/tcp comment 'HTTP' 2>&1; ufw allow 443/tcp comment 'HTTPS' 2>&1",
            "ufw allow 22/80/443", sudo=True)
        run(client, "ufw --force enable 2>&1; ufw status verbose 2>&1", "enable ufw", sudo=True)
    else:
        print("\n=== STEP 6: UFW firewall (dilewati) ===")
        print("[INFO] Jalankan ulang dengan --enable-firewall untuk mengaktifkan UFW (22/80/443).")
        run(client, "ufw status 2>&1 | head -3", "status UFW saat ini", sudo=True)

    # ------------------------------------------------------------------
    # STEP 7: Unattended security updates
    # ------------------------------------------------------------------
    print("\n=== STEP 7: Unattended security updates ===")
    run(client, "systemctl enable unattended-upgrades 2>&1; systemctl is-active unattended-upgrades", "enable unattended-upgrades", sudo=True)

    # ------------------------------------------------------------------
    # STEP 8: Placeholder index.html supaya nginx tidak 404 sebelum deploy pertama
    # ------------------------------------------------------------------
    print("\n=== STEP 8: Placeholder index.html ===")
    placeholder = (
        "<!DOCTYPE html><html lang='id'><head><meta charset='UTF-8'>"
        "<title>IVALORA GADGET</title></head><body style='font-family:sans-serif;text-align:center;padding:4rem'>"
        "<h1>IVALORA GADGET</h1><p>Server siap. Menunggu deployment pertama dari GitHub Actions.</p>"
        "</body></html>"
    )
    tmp_html = "/tmp/ivalora_placeholder.html"
    write_remote(sftp, tmp_html, placeholder)
    run(client, f"mkdir -p {APP_DIR}/releases/current/dist && cp {tmp_html} {APP_DIR}/releases/current/dist/index.html && "
                f"chown -R {USER}:www-data {APP_DIR}/releases/current",
        "pasang placeholder index.html", sudo=True)

    # ------------------------------------------------------------------
    # STEP 9: Verifikasi akhir
    # ------------------------------------------------------------------
    print("\n=== STEP 9: Verifikasi ===")
    run(client, "curl -s -o /dev/null -w 'HTTP localhost: %{http_code}\\n' http://localhost/", "tes HTTP")
    run(client, "curl -s http://localhost/ | grep -o '<title>[^<]*</title>' || true", "cek title")
    run(client, f"ls -la {APP_DIR}/ {APP_DIR}/releases/ {APP_DIR}/uploads/", "isi direktori aplikasi")
    run(client, "df -h / | tail -2; free -h | head -3", "resource usage")

    # ------------------------------------------------------------------
    # STEP 10: Ringkasan kredensial GitHub Secrets
    # ------------------------------------------------------------------
    print("\n=== STEP 10: Kredensial GitHub Actions ===")
    print(f"""
Isi GitHub Secrets (repo: portodit/ivalora-gadget):

  VPS_HOST    = {HOST}
  VPS_USER    = {USER}
  VPS_PASS    = (password user {USER} - sama dengan yang dipakai setup ini)

Deployment memakai sshpass + password, jadi tidak ada private key yang
disimpan di server atau di repo ini.
""")

    sftp.close()
    client.close()


if __name__ == "__main__":
    main()
