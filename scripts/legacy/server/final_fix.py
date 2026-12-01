import os
import paramiko
import bcrypt
import time

password = os.environ["ADMIN_PASSWORD"]
salt = bcrypt.gensalt()
hash = bcrypt.hashpw(password.encode(), salt).decode()
print(f"Hash: {hash[:50]}...")

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

escaped_hash = hash.replace("'", "''")

# Stop existing backend
client.exec_command("pkill -f 'node.*apps/api' 2>/dev/null")
time.sleep(1)

# Delete and re-insert admin with slug
insert_sql = f"DELETE FROM account_managers WHERE nik = '160203'; INSERT INTO account_managers (nik, nama, slug, email, password_hash, role, aktif, tipe, divisi, segmen, witel) VALUES ('160203', 'Admin Lesavi', 'admin-lesavi', 'admin@lesavi.com', '{escaped_hash}', 'super_admin', true, 'LESA', 'DPS', 'SURAMADU', null);"

stdin, stdout, stderr = client.exec_command(f'sudo -u postgres psql -d lesavi_db -c "{insert_sql}"')
print("DB Result:", stdout.read().decode()[:200])

# Start backend
start = (
    'cd /home/ivalora/LESAVI-SURAMADU && '
    f'DATABASE_URL="postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db" '
    f'PORT=8080 NODE_ENV=production SESSION_SECRET="{os.environ["SESSION_SECRET"]}" '
    'nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'
)
client.exec_command(start)

print("Waiting for backend to start...")
time.sleep(5)

# Check if running
stdin, stdout, stderr = client.exec_command("ps aux | grep node | grep api | grep -v grep")
print("Backend status:", stdout.read().decode()[:200])

# Test login
stdin, stdout, stderr = client.exec_command('curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{\\"email\\":\\"160203\\",\\"password\\":\\"admin123\\"}"')
print("Login response:", stdout.read().decode())

client.close()
print("Done")