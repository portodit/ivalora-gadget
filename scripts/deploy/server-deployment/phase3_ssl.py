"""
IVALORA GADGET - Phase 3: SSL / HTTPS Setup
1. Cek DNS propagation
2. Jalankan certbot --nginx di VPS via SSH
3. Verifikasi HTTPS berjalan
4. Test dry-run renewal
"""
import os
import sys, io, os, socket, subprocess, time

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

try:
    import paramiko
except ImportError:
    print("Installing paramiko...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "paramiko", "-q"])
    import paramiko

# ── CONFIG ────────────────────────────────────────────────────
VPS_HOST    = "103.183.74.104"
VPS_USER    = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
DOMAIN      = "ivaloragadget.com"
DOMAIN_WWW  = "www.ivaloragadget.com"
EMAIL       = "adit@ivaloragadget.com"   # email untuk notifikasi certbot

def ok(msg):   print(f"[OK] {msg}")
def info(msg): print(f"[..] {msg}")
def warn(msg): print(f"[!!] {msg}")
def header(msg): print(f"\n--- {msg} ---")


def ssh_connect():
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, port=22, username=VPS_USER, password=VPS_PASS,
                   timeout=30, banner_timeout=30)
    return client


def ssh_run(client, cmd, sudo_pass=None, timeout=120):
    """Jalankan command via SSH, return (stdout, stderr, exit_code)."""
    if sudo_pass and cmd.startswith("sudo "):
        # Inject password untuk sudo
        cmd_wrapped = f'echo "{sudo_pass}" | sudo -S bash -c \'{cmd[5:]}\''
    else:
        cmd_wrapped = cmd

    stdin, stdout, stderr = client.exec_command(cmd_wrapped, timeout=timeout, get_pty=True)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    err = stderr.read().decode("utf-8", errors="replace").strip()
    rc  = stdout.channel.recv_exit_status()
    return out, err, rc


def check_dns():
    """Pastikan domain pointing ke IP yang benar."""
    header("STEP 1: Cek DNS Propagation")
    try:
        resolved = socket.gethostbyname(DOMAIN)
        if resolved == VPS_HOST:
            ok(f"{DOMAIN} -> {resolved} (benar)")
            return True
        else:
            warn(f"{DOMAIN} -> {resolved} (BUKAN {VPS_HOST}!)")
            warn("DNS belum propagate. Tunggu beberapa menit lalu coba lagi.")
            return False
    except socket.gaierror as e:
        warn(f"DNS lookup gagal: {e}")
        warn("Cek apakah DNS A record sudah dikonfigurasi.")
        return False


def check_port_80():
    """Cek apakah port 80 accessible dari luar."""
    header("STEP 2: Cek Port 80")
    try:
        s = socket.create_connection((VPS_HOST, 80), timeout=10)
        s.close()
        ok("Port 80 terbuka dan accessible")
        return True
    except Exception as e:
        warn(f"Port 80 tidak bisa diakses: {e}")
        warn("Hubungi IDCloudHost live chat: minta buka port 80 dan 443")
        return False


def setup_ssl(client):
    """Jalankan certbot dan setup HTTPS."""
    header("STEP 3: Setup UFW port 443")
    out, err, rc = ssh_run(client, f"sudo ufw allow 443/tcp", sudo_pass=VPS_PASS)
    ok("UFW allow 443") if rc == 0 else warn(f"UFW: {err}")

    header("STEP 4: Jalankan Certbot")
    info(f"Domain: {DOMAIN}, {DOMAIN_WWW}")
    info("Ini bisa memakan waktu 1-2 menit...")

    certbot_cmd = (
        f"sudo certbot --nginx --non-interactive --agree-tos "
        f"-m {EMAIL} "
        f"-d {DOMAIN} -d {DOMAIN_WWW} "
        f"--redirect"
    )
    out, err, rc = ssh_run(client, certbot_cmd, sudo_pass=VPS_PASS, timeout=180)
    combined = out + err
    print(combined[-600:] if combined else "(no output)")

    if rc == 0 or "congratulations" in combined.lower():
        ok("Certbot berhasil! SSL certificate terpasang.")
        return True
    elif "certificate not yet due for renewal" in combined.lower():
        ok("Certificate sudah ada dan masih valid.")
        return True
    else:
        warn(f"Certbot gagal (exit {rc})")
        return False


def verify_https():
    """Verifikasi HTTPS berjalan."""
    header("STEP 5: Verifikasi HTTPS")
    try:
        result = subprocess.run(
            ["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}",
             "--max-time", "15", f"https://{DOMAIN}"],
            capture_output=True, text=True, timeout=20
        )
        code = result.stdout.strip()
        if code in ("200", "301", "302"):
            ok(f"https://{DOMAIN} -> HTTP {code}")
            return True
        else:
            warn(f"HTTPS response: {code}")
            return False
    except FileNotFoundError:
        # curl tidak ada di Windows, skip
        info("curl tidak ditemukan di local, skip verifikasi dari luar")
        return True
    except Exception as e:
        warn(f"Verifikasi gagal: {e}")
        return False


def test_renewal(client):
    """Dry-run certbot renewal."""
    header("STEP 6: Test Auto-Renewal (dry-run)")
    out, err, rc = ssh_run(client, "sudo certbot renew --dry-run",
                            sudo_pass=VPS_PASS, timeout=120)
    combined = out + err
    if "congratulations" in combined.lower() or "no renewals were attempted" in combined.lower() or rc == 0:
        ok("Auto-renewal berfungsi dengan baik")
    else:
        warn("Dry-run renewal ada masalah:")
        print(combined[-300:])


def show_cert_info(client):
    """Tampilkan info certificate."""
    header("Info Certificate")
    out, err, rc = ssh_run(client, "sudo certbot certificates", sudo_pass=VPS_PASS)
    if out:
        print(out)


def main():
    print("=" * 60)
    print("IVALORA GADGET - Phase 3: SSL / HTTPS Setup")
    print(f"Domain : {DOMAIN}")
    print(f"VPS    : {VPS_HOST}")
    print("=" * 60)

    # Step 1: DNS check
    dns_ok = check_dns()
    if not dns_ok:
        print("\n[BERHENTI] DNS belum siap. Jalankan ulang setelah DNS propagate.")
        print("Cek: https://dnschecker.org/#A/" + DOMAIN)
        return

    # Step 2: Port 80 check
    port_ok = check_port_80()
    if not port_ok:
        print("\n[BERHENTI] Port 80 tertutup. Hubungi IDCloudHost dulu.")
        return

    # Koneksi SSH
    header("Koneksi SSH ke VPS")
    try:
        info(f"Connecting {VPS_USER}@{VPS_HOST}...")
        client = ssh_connect()
        ok("SSH connected")
    except Exception as e:
        warn(f"SSH gagal: {e}")
        return

    try:
        # Step 3-4: Setup SSL
        ssl_ok = setup_ssl(client)

        if ssl_ok:
            # Step 5: Verify
            verify_https()

            # Step 6: Test renewal
            test_renewal(client)

            # Info certificate
            show_cert_info(client)

            print("\n" + "=" * 60)
            print("PHASE 3 SELESAI!")
            print("=" * 60)
            print(f"""
Akses production:
  HTTP  : http://{DOMAIN}  (auto-redirect ke HTTPS)
  HTTPS : https://{DOMAIN}

Langkah berikutnya:
  1. Update DOKU callback URL ke https://...
     Dashboard DOKU production -> Webhook URL

  2. Update Supabase redirect URL:
     https://supabase.com/dashboard/project/lhizerdgzshgmbygqugu
     -> Authentication -> URL Configuration
     Site URL: https://{DOMAIN}

  3. Rebuild + redeploy frontend:
     python phase2_deploy.py

  4. Isi DOKU & SMTP secrets di setup_production.py
     lalu jalankan ulang
""")
        else:
            warn("SSL setup gagal. Cek output di atas.")

    finally:
        client.close()


if __name__ == "__main__":
    main()
