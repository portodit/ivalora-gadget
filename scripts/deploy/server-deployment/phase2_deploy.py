"""
IVALORA GADGET - Phase 2: Manual First Deploy
1. Update nginx server_name ke domain
2. Upload dist/ ke VPS via SFTP
3. Reload nginx
4. Verify
"""
import os
import sys, io, os, subprocess, time

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
import paramiko

VPS_HOST     = "103.183.74.104"
VPS_USER     = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
DOMAIN       = "ivaloragadget.com"

SCRIPT_DIR   = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
DIST_DIR     = os.path.join(PROJECT_ROOT, "dist")

NGINX_CONFIG = f"""server {{
    listen 80;
    server_name {DOMAIN} www.{DOMAIN} {VPS_HOST};

    root /var/www/ivalora/dist;
    index index.html;

    location / {{
        try_files $uri $uri/ /index.html;
    }}

    location ~* \\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|webp)$ {{
        expires 1y;
        add_header Cache-Control "public, immutable";
    }}

    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript application/wasm;
    gzip_vary on;
    gzip_min_length 1024;

    access_log /var/log/nginx/ivalora_access.log;
    error_log  /var/log/nginx/ivalora_error.log;
}}
"""

def run(client, cmd, desc="", sudo_pass=None, timeout=60):
    print(f"\n[.] {desc or cmd[:70]}")
    full = f"echo '{sudo_pass}' | sudo -S bash -c \"{cmd}\" 2>&1" if sudo_pass else cmd
    _, stdout, _ = client.exec_command(full, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    rc  = stdout.channel.recv_exit_status()
    if out: print(f"    {out[:400]}")
    print(f"    rc={rc}")
    return out, rc

def upload_dir(sftp, local_dir, remote_dir):
    """Recursively upload local_dir to remote_dir via SFTP."""
    total = 0
    for root, dirs, files in os.walk(local_dir):
        rel = os.path.relpath(root, local_dir)
        remote_root = remote_dir if rel == "." else f"{remote_dir}/{rel.replace(os.sep, '/')}"
        try:
            sftp.stat(remote_root)
        except FileNotFoundError:
            sftp.mkdir(remote_root)
        for fname in files:
            local_path  = os.path.join(root, fname)
            remote_path = f"{remote_root}/{fname}"
            sftp.put(local_path, remote_path)
            total += 1
            if total % 20 == 0:
                print(f"    uploaded {total} files...")
    return total

def main():
    print("=" * 60)
    print("IVALORA GADGET - Phase 2: Manual First Deploy")
    print("=" * 60)

    # ── STEP 1: pnpm build
    print("\n--- STEP 1: Build React app (pnpm build) ---")
    if os.path.exists(DIST_DIR):
        import shutil
        shutil.rmtree(DIST_DIR)
        print("    Cleaned old dist/")

    result = subprocess.run(
        "pnpm build",
        cwd=PROJECT_ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        shell=True,
    )
    if result.returncode != 0:
        print("BUILD FAILED:")
        print(result.stdout[-2000:])
        print(result.stderr[-2000:])
        sys.exit(1)

    # Count output
    file_count = sum(len(files) for _, _, files in os.walk(DIST_DIR))
    dist_size  = sum(
        os.path.getsize(os.path.join(r, f))
        for r, _, fs in os.walk(DIST_DIR) for f in fs
    )
    print(f"    Build OK — {file_count} files, {dist_size//1024} KB total")
    print(result.stdout[-500:] if result.stdout else "")

    # ── STEP 2: Connect VPS
    print(f"\n--- STEP 2: Connect to {VPS_HOST} ---")
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    sftp = client.open_sftp()
    print("    Connected!")

    # ── STEP 3: Update nginx server_name (skip if SSL already active)
    print("\n--- STEP 3: Update nginx config ---")
    ssl_check, _ = run(client, "grep -l 'listen 443' /etc/nginx/sites-enabled/ivalora 2>/dev/null || true", "Check SSL config")
    if ssl_check.strip():
        print("    [skip] SSL config sudah aktif — tidak overwrite nginx config")
    else:
        tmp = "/tmp/ivalora_nginx.conf"
        with sftp.open(tmp, "w") as f:
            f.write(NGINX_CONFIG)
        run(client, f"cp {tmp} /etc/nginx/sites-available/ivalora",
            "Install nginx config", sudo_pass=VPS_PASS)
        out, rc = run(client, "nginx -t 2>&1", "Test nginx config", sudo_pass=VPS_PASS)
        if rc != 0:
            print("    NGINX CONFIG ERROR — aborting")
            sys.exit(1)

    # ── STEP 4: Upload dist/
    print("\n--- STEP 4: Upload dist/ to VPS ---")
    # Upload to home dir (writable by ivalora user via SFTP), then sudo mv
    tmp_dist = "/home/ivalora/dist_upload"
    run(client, f"rm -rf {tmp_dist} && mkdir -p {tmp_dist}", "Prepare temp dir")

    print("    Uploading files...")
    total = upload_dir(sftp, DIST_DIR, tmp_dist)
    print(f"    Uploaded {total} files")

    # Swap: backup old dist, move new one in (needs sudo for /var/www)
    run(client,
        f"rm -rf /var/www/ivalora/dist.bak && "
        f"mv /var/www/ivalora/dist /var/www/ivalora/dist.bak 2>/dev/null || true && "
        f"cp -r {tmp_dist} /var/www/ivalora/dist && "
        f"chown -R ivalora:www-data /var/www/ivalora/dist && "
        f"rm -rf {tmp_dist}",
        "Swap dist/ (atomic)", sudo_pass=VPS_PASS)

    # ── STEP 5: Reload nginx
    print("\n--- STEP 5: Reload nginx ---")
    run(client, "systemctl reload nginx", "Reload nginx", sudo_pass=VPS_PASS)
    time.sleep(1)
    run(client, "systemctl is-active nginx", "nginx status")

    # ── STEP 6: Verify
    print("\n--- STEP 6: Verify ---")
    run(client, "ls -la /var/www/ivalora/dist/ | head -15", "dist/ contents")
    out, _ = run(client, f"curl -s -o /dev/null -w '%{{http_code}}' http://localhost/", "HTTP localhost")
    out2, _ = run(client, f"curl -s -o /dev/null -w '%{{http_code}}' http://{VPS_HOST}/", "HTTP via IP")
    run(client, "curl -s http://localhost/ | grep -o '<title>[^<]*</title>'", "Page title")

    sftp.close()
    client.close()

    print("\n" + "=" * 60)
    print("Phase 2 COMPLETE!")
    print(f"  http://{VPS_HOST}")
    print(f"  http://{DOMAIN}  (setelah DNS propagasi)")
    print("=" * 60)
    print("""
NEXT — Phase SSL (Phase 4 partial):
  Setelah DNS propagasi, jalankan:
  python phase3_ssl.py
  (akan run certbot --nginx -d ivaloragadget.com -d www.ivaloragadget.com)
""")

if __name__ == "__main__":
    main()
