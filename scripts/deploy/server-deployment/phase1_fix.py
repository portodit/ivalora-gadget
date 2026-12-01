"""
IVALORA GADGET - VPS Phase 1 Fix
Fix: remove IPv6 from nginx (VPS doesn't support it) + fix dpkg conflict
"""
import os
import sys
import io
import time

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
# nginx config WITHOUT IPv6 (VPS doesn't support it)
NGINX_CONFIG_NO_IPV6 = """server {
    listen 80;
    server_name _;

    root /var/www/ivalora/dist;
    index index.html;

    # SPA fallback - semua route ke index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache static assets
    location ~* \\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Gzip
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;
    gzip_vary on;

    access_log /var/log/nginx/ivalora_access.log;
    error_log  /var/log/nginx/ivalora_error.log;
}
"""

def run(client, cmd, desc="", sudo_pass=None, timeout=60):
    print(f"\n[CMD] {desc or cmd[:80]}")
    if sudo_pass:
        full_cmd = f"echo '{sudo_pass}' | sudo -S bash -c \"{cmd}\" 2>&1"
    else:
        full_cmd = cmd
    stdin, stdout, stderr = client.exec_command(full_cmd, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    err = stderr.read().decode("utf-8", errors="replace").strip()
    exit_code = stdout.channel.recv_exit_status()
    combined = (out + "\n" + err).strip()
    if combined:
        print(f"[OUT] {combined[:800]}")
    print(f"[RC]  {exit_code}")
    return out, err, exit_code

def main():
    print("=" * 60)
    print("IVALORA GADGET - VPS Phase 1 Fix")
    print("=" * 60)

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    print("Connected!")

    sftp = client.open_sftp()
    P = VPS_PASS

    # ----------------------------------------------------------------
    # FIX 1: dpkg conflict - force-configure nginx
    # ----------------------------------------------------------------
    print("\n--- FIX 1: Resolve dpkg conflict ---")

    # The issue is likely nginx was reinstalled but dpkg state is corrupted
    # Try to force configure
    run(client, "dpkg --configure -a", "dpkg --configure -a", sudo_pass=P, timeout=120)

    # If still failing, force reinstall nginx
    run(client,
        "DEBIAN_FRONTEND=noninteractive apt-get install --reinstall -y nginx 2>&1 | tail -15",
        "Reinstall nginx", sudo_pass=P, timeout=120)

    # Check dpkg status
    run(client, "dpkg -l nginx | tail -3", "nginx dpkg status")
    run(client, "nginx -v 2>&1", "nginx version")

    # ----------------------------------------------------------------
    # FIX 2: nginx config - remove IPv6 (VPS doesn't support it)
    # ----------------------------------------------------------------
    print("\n--- FIX 2: Update nginx config (no IPv6) ---")

    # Write new config via SFTP
    tmp = "/tmp/ivalora_nginx.conf"
    with sftp.open(tmp, "w") as f:
        f.write(NGINX_CONFIG_NO_IPV6)

    run(client, f"cp {tmp} /etc/nginx/sites-available/ivalora",
        "Install nginx config (no IPv6)", sudo_pass=P)

    # Make sure sites-enabled symlink exists
    run(client, "ln -sf /etc/nginx/sites-available/ivalora /etc/nginx/sites-enabled/ivalora",
        "Ensure symlink exists", sudo_pass=P)
    run(client, "rm -f /etc/nginx/sites-enabled/default",
        "Remove default site", sudo_pass=P)

    # Test config
    out, err, rc = run(client, "nginx -t 2>&1", "Test nginx config", sudo_pass=P)
    if rc != 0:
        print("[WARN] nginx config still failing, checking error...")
        run(client, "cat /etc/nginx/sites-available/ivalora", "Show config")
        run(client, "cat /etc/nginx/nginx.conf | grep listen", "Check main nginx.conf")
    else:
        print("[OK] nginx config test passed!")

    # Fix file ownership in dist/
    run(client, "chown -R ivalora:www-data /var/www/ivalora",
        "Fix dist ownership", sudo_pass=P)

    # ----------------------------------------------------------------
    # FIX 3: Start / restart nginx
    # ----------------------------------------------------------------
    print("\n--- FIX 3: Start nginx ---")
    run(client, "systemctl start nginx 2>&1", "Start nginx", sudo_pass=P)
    time.sleep(2)
    run(client, "systemctl status nginx --no-pager 2>&1 | head -25",
        "nginx status", sudo_pass=P)

    # ----------------------------------------------------------------
    # FIX 4: Now try installing certbot (after nginx is configured)
    # ----------------------------------------------------------------
    print("\n--- FIX 4: Install certbot / python3-certbot-nginx ---")
    run(client,
        "DEBIAN_FRONTEND=noninteractive apt-get install -y -f python3-certbot-nginx 2>&1 | tail -10",
        "Install python3-certbot-nginx", sudo_pass=P, timeout=120)

    # ----------------------------------------------------------------
    # VERIFY: HTTP test
    # ----------------------------------------------------------------
    print("\n--- VERIFY: HTTP Test ---")
    run(client, "systemctl is-active nginx", "nginx active?")
    run(client, "curl -s -o /dev/null -w '%{http_code}' http://localhost/",
        "HTTP response code (should be 200)")
    run(client, "curl -s http://localhost/ | grep -o '<title>[^<]*</title>'",
        "Page title from localhost")

    print("\n--- SYSTEM STATUS ---")
    run(client, "systemctl is-active nginx", "nginx")
    run(client, "systemctl is-active fail2ban", "fail2ban")
    run(client, "ufw status 2>&1 | head -10", "UFW", sudo_pass=P)

    sftp.close()
    client.close()

    print("\n" + "=" * 60)
    print("Fix complete!")
    print("Test in browser: http://103.183.74.104")
    print("=" * 60)

if __name__ == "__main__":
    main()
