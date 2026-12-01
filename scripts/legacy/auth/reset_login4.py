import os
import paramiko
import time
import base64

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Generate hash using Python's bcrypt
import subprocess
result = subprocess.run(['python', '-c', 'import bcrypt; print(bcrypt.hashpw(b"admin123", bcrypt.gensalt()).decode())'], capture_output=True, text=True)
python_hash = result.stdout.strip()
print(f"Python hash: {python_hash}")

# Encode hash as base64 to avoid escaping issues
hash_bytes = python_hash.encode('utf-8')
hash_b64 = base64.b64encode(hash_bytes).decode('utf-8')
print(f"Base64 encoded: {hash_b64}")

# Write base64 to VPS
client.exec_command(f'echo "{hash_b64}" > /tmp/hash_b64.txt')

# Read back and decode
stdin, stdout, stderr = client.exec_command("cat /tmp/hash_b64.txt")
saved_b64 = stdout.read().decode().strip()
decoded_hash = base64.b64decode(saved_b64).decode('utf-8')
print(f"Decoded hash: {decoded_hash}")

# Update database - use COPY FROM to avoid escaping
# First, write the hash to a file with proper permissions
client.exec_command(f'echo "{decoded_hash}" > /tmp/hash_to_use.txt')

# Use psql with COPY
upd_cmd = f'psql -U postgres -d lesavi_db -c "UPDATE account_managers SET password_hash = \'{decoded_hash}\' WHERE nik = \'160203\';"'
stdin, stdout, stderr = client.exec_command(upd_cmd)
print("Update:", stdout.read().decode())

# Verify
stdin, stdout, stderr = client.exec_command("psql -U postgres -d lesavi_db -c \"SELECT nik, length(password_hash) as len FROM account_managers WHERE nik='160203';\"")
print("Verify:", stdout.read().decode())

# Restart backend
print("\nRestarting backend...")
stdin, stdout, stderr = client.exec_command("pkill -f 'node.*apps/api'")
time.sleep(2)

start = f'cd /home/ivalora/LESAVI-SURAMADU && DATABASE_URL="postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db" PORT=8080 nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'
stdin, stdout, stderr = client.exec_command(start)
time.sleep(5)

# Test login
print("\nTest login:")
test_cmd = 'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d \'{"email":"160203","password":"admin123"}\''
stdin, stdout, stderr = client.exec_command(test_cmd)
print(stdout.read().decode())

client.close()
print("\n=== DONE ===")