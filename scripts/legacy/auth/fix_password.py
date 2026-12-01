import os
import paramiko
import bcrypt

# Generate hash untuk password dari ADMIN_PASSWORD
password = os.environ["ADMIN_PASSWORD"]
salt = bcrypt.gensalt()
hash = bcrypt.hashpw(password.encode(), salt).decode()
print(f"New hash: {hash[:50]}...")

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

escaped_hash = hash.replace("'", "''")

# Update password for NIK 160203
update = f"UPDATE account_managers SET password_hash = '{escaped_hash}' WHERE nik = '160203';"
stdin, stdout, stderr = client.exec_command(f'sudo -u postgres psql -d lesavi_db -c "{update}"')
print("Update result:", stdout.read().decode())

# Test login
print("\nTesting login with NIK 160203 / admin123:")
stdin, stdout, stderr = client.exec_command('curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{\\"nik\\":\\"160203\\",\\"password\\":\\"admin123\\"}"')
print(stdout.read().decode())

client.close()
print("\nDone!")