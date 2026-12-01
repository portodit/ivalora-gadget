import os
import paramiko
import bcrypt

# Generate a proper bcrypt hash untuk password dari ADMIN_PASSWORD
password = os.environ["ADMIN_PASSWORD"]
salt = bcrypt.gensalt()
hash = bcrypt.hashpw(password.encode(), salt).decode()
print(f"Generated hash: {hash}")

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Escape single quotes in hash for psql
escaped_hash = hash.replace("'", "''")

# Insert admin with slug
insert_sql = f"""
DELETE FROM account_managers WHERE nik = '160203';
INSERT INTO account_managers (nik, nama, slug, email, password_hash, role, aktif, tipe, divisi, segmen, witel, jabatan)
VALUES ('160203', 'Admin Lesavi', 'admin-lesavi', 'admin@lesavi.com', '{escaped_hash}', 'super_admin', true, 'LESA', 'DPS', 'SURAMADU', null);
"""

stdin, stdout, stderr = client.exec_command(f'sudo -u postgres psql -d lesavi_db -c "{insert_sql}"')
print("Insert result:")
print(stdout.read().decode('utf-8', errors='replace'))

# Now start the backend
db_password = os.environ["PROD_DB_PASS"]
session_secret = os.environ["SESSION_SECRET"]
start_cmd = f'''cd /home/ivalora/LESAVI-SURAMADU && \
DATABASE_URL="postgresql://postgres:{db_password}@localhost:5432/lesavi_db" \
PORT=8080 NODE_ENV=production SESSION_SECRET="{session_secret}" \
nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'''

stdin, stdout, stderr = client.exec_command(start_cmd)
print("Start result:")
print(stdout.read().decode('utf-8', errors='replace'))

import time
time.sleep(5)

# Test login
stdin, stdout, stderr = client.exec_command("curl -s -X POST http://127.0.0.1:8080/api/auth/login -H 'Content-Type: application/json' -d '{\"email\":\"160203\",\"password\":\"' + password + '\"}'")
print("Login test:")
print(stdout.read().decode('utf-8', errors='replace'))

client.close()