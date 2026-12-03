"""Run setup-vps-storage.sh on VPS dan simpan API secret ke file lokal.

API secret tidak dicetak ke terminal; ditulis ke file di luar repo.
"""
import os
import sys, io, time
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
import paramiko
from ssh_client import connect as ssh_connect

VPS_HOST = "210.79.190.214"
VPS_USER = "ivlr"
VPS_PASS = os.environ["VPS_PASS"]
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))

client = ssh_connect(VPS_HOST, VPS_USER, VPS_PASS)
sftp = client.open_sftp()

print("Uploading setup-vps-storage.sh...")
sftp.put(os.path.join(SCRIPT_DIR, "setup-vps-storage.sh"), f"/home/{VPS_USER}/setup-vps-storage.sh")
sftp.close()

# Fix line endings (Windows CRLF -> Unix LF) and make executable
_, o, _ = client.exec_command("sed -i 's/\\r//' ~/setup-vps-storage.sh && chmod +x ~/setup-vps-storage.sh")
o.channel.recv_exit_status()

print("Running setup script (this takes ~2 minutes)...\n")
print("=" * 60)

_, stdout, stderr = client.exec_command(
    f"echo '{VPS_PASS}' | sudo -S bash ~/setup-vps-storage.sh 2>&1",
    timeout=300,
    get_pty=True,
)

api_secret = None
output_lines = []

for line in stdout:
    line = line.rstrip()
    output_lines.append(line)
    print(line)
    if "API Secret digenerate:" in line:
        api_secret = line.split("API Secret digenerate:")[-1].strip()

print("=" * 60)

# Also try reading .env from the service dir
if not api_secret:
    _, o2, _ = client.exec_command(f"cat /home/{VPS_USER}/upload-service/.env 2>/dev/null")
    env_content = o2.read().decode("utf-8", errors="replace")
    for line in env_content.splitlines():
        if line.startswith("API_SECRET="):
            api_secret = line.split("=", 1)[1].strip()

client.close()

if api_secret:
    out_path = os.path.join(os.environ.get("TEMP", "/tmp"), "ivalora_upload_secret.env")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(f"API_SECRET={api_secret}\n")
    os.chmod(out_path, 0o600)
    print(f"\nAPI_SECRET disimpan ke {out_path} (mode 600, tidak dicetak).")
    print('Tambahkan ke .env project:')
    print('VITE_UPLOAD_URL="http://210.79.190.214/upload-api"')
else:
    print("\nGagal mendapat API secret otomatis.")
    print(f"Jalankan manual di VPS: cat /home/{VPS_USER}/upload-service/.env")
