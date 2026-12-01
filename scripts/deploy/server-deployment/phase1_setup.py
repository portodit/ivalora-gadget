"""
IVALORA GADGET - VPS Phase 1 Setup
Fixed: no emoji in print, explicit stdout encoding
"""
import os
import sys
import io
import time

# Force UTF-8 output on Windows
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

try:
    import paramiko
except ImportError:
    print("Installing paramiko...")
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "paramiko"])
    import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
NGINX_CONFIG = """server {
    listen 80;
    listen [::]:80;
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

FAIL2BAN_SSHD = """[sshd]
enabled = true
port    = ssh
filter  = sshd
logpath = /var/log/auth.log
maxretry = 5
bantime  = 3600
findtime = 600
"""

TEST_HTML = """<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>IVALORA GADGET</title>
  <style>
    body { font-family: sans-serif; display: flex; align-items: center; justify-content: center;
           height: 100vh; margin: 0; background: #f8fafc; }
    .card { text-align: center; padding: 2rem 3rem; border-radius: 12px;
            background: white; box-shadow: 0 4px 24px rgba(0,0,0,.08); }
    h1 { color: #1e293b; margin: 0 0 .5rem; }
    p  { color: #64748b; margin: 0; }
    .badge { display: inline-block; margin-top: 1rem; padding: .25rem .75rem;
             background: #dcfce7; color: #16a34a; border-radius: 999px; font-size: .875rem; }
  </style>
</head>
<body>
  <div class="card">
    <h1>IVALORA GADGET</h1>
    <p>Server berjalan dengan baik.</p>
    <div class="badge">nginx OK</div>
  </div>
</body>
</html>
"""

def run(client, cmd, desc="", sudo_pass=None, timeout=60):
    print(f"\n[CMD] {desc or cmd[:80]}")
    stdin, stdout, stderr = client.exec_command(
        f"sudo -S bash -c '{cmd}'" if sudo_pass else cmd,
        timeout=timeout
    )
    if sudo_pass:
        stdin.write(sudo_pass + "\n")
        stdin.flush()
    out = stdout.read().decode("utf-8", errors="replace").strip()
    err = stderr.read().decode("utf-8", errors="replace").strip()
    exit_code = stdout.channel.recv_exit_status()
    if out:
        print(f"[OUT] {out[:500]}")
    if err and exit_code != 0:
        print(f"[ERR] {err[:500]}")
    print(f"[RC]  {exit_code}")
    return out, err, exit_code

def write_remote_file(sftp, path, content, mode=0o644):
    """Write a file via SFTP to a temp path first, then sudo mv."""
    tmp = f"/tmp/{path.replace('/', '_').lstrip('_')}"
    with sftp.open(tmp, "w") as f:
        f.write(content)
    sftp.chmod(tmp, mode)
    return tmp

def main():
    print("=" * 60)
    print("IVALORA GADGET - VPS Phase 1 Setup")
    print(f"Target: {VPS_HOST}")
    print("=" * 60)

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())

    print(f"\nConnecting to {VPS_HOST}...")
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    print("Connected!")

    sftp = client.open_sftp()
    P = VPS_PASS

    # ----------------------------------------------------------------
    # STEP 1: Verify what's already installed
    # ----------------------------------------------------------------
    print("\n--- STEP 1: Verify Installed Packages ---")
    run(client, "nginx -v 2>&1", "Check nginx version")
    run(client, "fail2ban-server --version 2>&1", "Check fail2ban version")
    run(client, "ufw --version 2>&1 | head -1", "Check ufw version")
    run(client, "certbot --version 2>&1", "Check certbot version")

    # ----------------------------------------------------------------
    # STEP 2: Fix any dpkg issues + install missing
    # ----------------------------------------------------------------
    print("\n--- STEP 2: Fix dpkg + ensure all packages installed ---")
    run(client, "dpkg --configure -a 2>&1 | tail -5", "Fix dpkg", sudo_pass=P, timeout=120)
    run(client,
        "DEBIAN_FRONTEND=noninteractive apt-get install -y -f certbot python3-certbot-nginx 2>&1 | tail -10",
        "Install/fix certbot", sudo_pass=P, timeout=120)

    # ----------------------------------------------------------------
    # STEP 3: UFW Firewall
    # ----------------------------------------------------------------
    print("\n--- STEP 3: Configure UFW Firewall ---")
    run(client, "ufw --force reset 2>&1", "Reset UFW to defaults", sudo_pass=P)
    run(client, "ufw default deny incoming 2>&1", "UFW: deny all incoming", sudo_pass=P)
    run(client, "ufw default allow outgoing 2>&1", "UFW: allow all outgoing", sudo_pass=P)
    run(client, "ufw allow 22/tcp comment 'SSH' 2>&1", "UFW: allow SSH (22)", sudo_pass=P)
    run(client, "ufw allow 80/tcp comment 'HTTP' 2>&1", "UFW: allow HTTP (80)", sudo_pass=P)
    run(client, "ufw allow 443/tcp comment 'HTTPS' 2>&1", "UFW: allow HTTPS (443)", sudo_pass=P)
    run(client, "ufw --force enable 2>&1", "UFW: enable firewall", sudo_pass=P)
    run(client, "ufw status verbose 2>&1", "UFW: status", sudo_pass=P)

    # ----------------------------------------------------------------
    # STEP 4: App Directory Structure
    # ----------------------------------------------------------------
    print("\n--- STEP 4: Create App Directory ---")
    run(client, "mkdir -p /var/www/ivalora/dist 2>&1", "Create /var/www/ivalora/dist", sudo_pass=P)
    run(client, f"chown -R {VPS_USER}:www-data /var/www/ivalora 2>&1", "Set ownership", sudo_pass=P)
    run(client, "chmod -R 755 /var/www/ivalora 2>&1", "Set permissions", sudo_pass=P)
    run(client, f"usermod -aG www-data {VPS_USER} 2>&1", "Add ivalora to www-data group", sudo_pass=P)

    # Upload test HTML
    tmp = write_remote_file(sftp, "/var/www/ivalora/dist/index.html", TEST_HTML)
    run(client, f"cp {tmp} /var/www/ivalora/dist/index.html 2>&1", "Deploy test index.html", sudo_pass=P)
    run(client, "ls -la /var/www/ivalora/dist/ 2>&1", "Verify app dir contents")

    # ----------------------------------------------------------------
    # STEP 5: Nginx Configuration
    # ----------------------------------------------------------------
    print("\n--- STEP 5: Configure Nginx ---")

    # Write nginx config via SFTP then move with sudo
    tmp_nginx = write_remote_file(sftp, "/etc/nginx/sites-available/ivalora", NGINX_CONFIG)
    run(client, f"cp {tmp_nginx} /etc/nginx/sites-available/ivalora 2>&1",
        "Install nginx ivalora config", sudo_pass=P)

    # Disable default site, enable ivalora
    run(client, "rm -f /etc/nginx/sites-enabled/default 2>&1", "Disable nginx default site", sudo_pass=P)
    run(client, "ln -sf /etc/nginx/sites-available/ivalora /etc/nginx/sites-enabled/ivalora 2>&1",
        "Enable ivalora site", sudo_pass=P)

    # Test and reload nginx
    out, err, rc = run(client, "nginx -t 2>&1", "Test nginx config", sudo_pass=P)
    if rc != 0:
        print("[WARN] nginx config test failed! Check config above.")
    else:
        run(client, "systemctl reload nginx 2>&1", "Reload nginx", sudo_pass=P)
        run(client, "systemctl status nginx --no-pager 2>&1 | head -20", "nginx status", sudo_pass=P)

    # ----------------------------------------------------------------
    # STEP 6: Fail2ban Configuration
    # ----------------------------------------------------------------
    print("\n--- STEP 6: Configure Fail2ban ---")
    tmp_f2b = write_remote_file(sftp, "/etc/fail2ban/jail.d/sshd.local", FAIL2BAN_SSHD)
    run(client, f"cp {tmp_f2b} /etc/fail2ban/jail.d/sshd.local 2>&1",
        "Install fail2ban SSH jail", sudo_pass=P)
    run(client, "systemctl restart fail2ban 2>&1", "Restart fail2ban", sudo_pass=P)
    run(client, "systemctl enable fail2ban 2>&1", "Enable fail2ban on boot", sudo_pass=P)
    run(client, "fail2ban-client status 2>&1", "fail2ban status", sudo_pass=P)
    time.sleep(2)
    run(client, "fail2ban-client status sshd 2>&1", "fail2ban sshd jail status", sudo_pass=P)

    # ----------------------------------------------------------------
    # STEP 7: Unattended Security Updates
    # ----------------------------------------------------------------
    print("\n--- STEP 7: Automatic Security Updates ---")
    run(client,
        "DEBIAN_FRONTEND=noninteractive apt-get install -y unattended-upgrades apt-listchanges 2>&1 | tail -5",
        "Install unattended-upgrades", sudo_pass=P, timeout=120)
    run(client, "dpkg-reconfigure --priority=low unattended-upgrades <<< $'\\n' 2>&1 | tail -3",
        "Enable unattended-upgrades", sudo_pass=P)
    run(client, "systemctl enable unattended-upgrades 2>&1", "Enable service", sudo_pass=P)
    run(client, "systemctl status unattended-upgrades --no-pager 2>&1 | head -10", "Status", sudo_pass=P)

    # ----------------------------------------------------------------
    # STEP 8: Generate SSH Deploy Key for GitHub Actions
    # ----------------------------------------------------------------
    print("\n--- STEP 8: Generate SSH Deploy Key ---")
    run(client, "mkdir -p ~/.ssh && chmod 700 ~/.ssh 2>&1", "Create .ssh dir")
    run(client,
        "test -f ~/.ssh/github_deploy || ssh-keygen -t ed25519 -C 'github-actions-deploy@ivalora' -f ~/.ssh/github_deploy -N '' 2>&1",
        "Generate deploy key (skip if exists)")
    run(client, "cat ~/.ssh/github_deploy.pub 2>&1", "Public key (add to GitHub Deploy Keys)")

    # Add to authorized_keys if not already there
    run(client,
        "grep -qf ~/.ssh/github_deploy.pub ~/.ssh/authorized_keys 2>/dev/null || cat ~/.ssh/github_deploy.pub >> ~/.ssh/authorized_keys 2>&1",
        "Add deploy key to authorized_keys")
    run(client, "chmod 600 ~/.ssh/authorized_keys 2>&1", "Fix authorized_keys permissions")

    # Show private key for GitHub Secrets
    print("\n[IMPORTANT] Private key for GitHub Secret VPS_SSH_KEY:")
    run(client, "cat ~/.ssh/github_deploy 2>&1", "PRIVATE KEY (copy to GitHub Secrets)")

    # ----------------------------------------------------------------
    # STEP 9: Enable nginx + fail2ban on boot, final status
    # ----------------------------------------------------------------
    print("\n--- STEP 9: Enable Services on Boot ---")
    run(client, "systemctl enable nginx 2>&1", "Enable nginx on boot", sudo_pass=P)
    run(client, "systemctl enable fail2ban 2>&1", "Enable fail2ban on boot", sudo_pass=P)

    # ----------------------------------------------------------------
    # STEP 10: Connectivity Test
    # ----------------------------------------------------------------
    print("\n--- STEP 10: Final Verification ---")
    run(client, "systemctl is-active nginx 2>&1", "nginx running?")
    run(client, "systemctl is-active fail2ban 2>&1", "fail2ban running?")
    run(client, "ufw status 2>&1", "UFW status", sudo_pass=P)
    run(client, "ls -la /var/www/ivalora/dist/ 2>&1", "App dir contents")
    run(client, "curl -s http://localhost/ | grep -o '<title>[^<]*</title>' 2>&1",
        "HTTP test: curl localhost")
    run(client, "df -h / 2>&1", "Disk usage")
    run(client, "free -h 2>&1", "Memory usage")

    sftp.close()
    client.close()

    print("\n" + "=" * 60)
    print("Phase 1 Setup COMPLETE")
    print("=" * 60)
    print("""
NEXT STEPS:
  1. Copy the PRIVATE KEY shown above to GitHub Secrets as VPS_SSH_KEY
  2. Add VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY to GitHub Secrets
  3. Test HTTP access: http://103.183.74.104
  4. If you have a domain, point A record to 103.183.74.104
  5. Then run: sudo certbot --nginx -d yourdomain.com

Phase 2 (Manual Deploy) is ready to begin.
""")

if __name__ == "__main__":
    main()
