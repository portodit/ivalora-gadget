import os
import paramiko
import time

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Generate hash using Python's bcrypt (same as bcryptjs)
import subprocess
result = subprocess.run(['python', '-c', 'import bcrypt; print(bcrypt.hashpw(b"admin123", bcrypt.gensalt()).decode())'], capture_output=True, text=True)
python_hash = result.stdout.strip()
print(f"Python generated hash: {python_hash[:50]}...")

# Write hash to temp file on VPS
client.exec_command(f'echo "{python_hash}" > /tmp/new_hash.txt')
time.sleep(1)

# Read back to verify
stdin, stdout, stderr = client.exec_command("cat /tmp/new_hash.txt")
saved_hash = stdout.read().decode().strip()
print(f"Saved hash: {saved_hash[:50]}...")

# Update database with Python hash
upd = f"UPDATE account_managers SET password_hash = '{saved_hash}' WHERE nik = '160203';"
cmd = f'psql -U postgres -d lesavi_db -c "{upd}"'
stdin, stdout, stderr = client.exec_command(cmd)
print("Update result:", stdout.read().decode())

# Kill and restart backend
print("\nRestarting backend...")
stdin, stdout, stderr = client.exec_command("pkill -f 'node.*apps/api'; sleep 2")
time.sleep(2)

start = f'cd /home/ivalora/LESAVI-SURAMADU && DATABASE_URL="postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db" PORT=8080 nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'
stdin, stdout, stderr = client.exec_command(start)
time.sleep(5)

# Test
print("\nTest login:")
test_cmd = 'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d \'{"email":"160203","password":"admin123"}\''
stdin, stdout, stderr = client.exec_command(test_cmd)
print(stdout.read().decode())

client.close()
print("\n=== DONE ===")