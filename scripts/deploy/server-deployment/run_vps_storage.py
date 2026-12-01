"""Run setup-vps-storage.sh on VPS and capture the generated API secret."""
import os
import sys, io, time
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
SCRIPT_DIR = r"C:\Users\USER\Downloads\IVALORA-GADGET\scripts\deploy\server-deployment"

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
sftp = client.open_sftp()

print("Uploading setup-vps-storage.sh...")
sftp.put(f"{SCRIPT_DIR}\\setup-vps-storage.sh", "/home/ivalora/setup-vps-storage.sh")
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
    _, o2, _ = client.exec_command("cat /home/ivalora/upload-service/.env 2>/dev/null")
    env_content = o2.read().decode("utf-8", errors="replace")
    for line in env_content.splitlines():
        if line.startswith("API_SECRET="):
            api_secret = line.split("=", 1)[1].strip()

client.close()

if api_secret:
    print(f"\nAPI_SECRET = {api_secret}")
    print("\nTambahkan ke .env project:")
    print(f'VITE_UPLOAD_URL="https://ivaloragadget.com/upload-api"')
    print(f'VITE_UPLOAD_SECRET="{api_secret}"')
else:
    print("\nGagal mendapat API secret otomatis.")
    print("Jalankan manual di VPS: cat ~/upload-service/.env")
