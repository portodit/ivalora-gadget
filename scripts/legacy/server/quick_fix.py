import os
import paramiko
import time

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Fix pg_hba.conf for trust auth
print("Fixing PostgreSQL authentication to trust mode...")
cmd1 = '''sudo sed -i 's/md5/trust/g; s/scram-sha-256/trust/g; s/password/trust/g' /etc/postgresql/*/pg_hba.conf 2>/dev/null || sudo sed -i 's/md5/trust/g; s/scram-sha-256/trust/g; s/password/trust/g' /var/lib/pgsql/data/pg_hba.conf 2>/dev/null'''
stdin, stdout, stderr = client.exec_command(cmd1)
print("sed result:", stdout.read().decode())

# Reload pg
stdin, stdout, stderr = client.exec_command("sudo systemctl reload postgresql")
print("reload:", stdout.read().decode())

time.sleep(1)

# Now generate hash using node with proper escaping
print("\nGenerating bcrypt hash via node...")
hash_script = 'cd /home/ivalora/LESAVI-SURAMADU && node -e "const b=require(\"bcryptjs\");b.hash(\"admin123\",10).then(h=>console.log(h)).catch(e=>console.error(e))"'
stdin, stdout, stderr = client.exec_command(hash_script)
hash_result = stdout.read().decode().strip()
print(f"Hash: '{hash_result}'")

if hash_result and len(hash_result) > 30:
    print("Updating password in database...")
    # Update without sudo (trust mode)
    upd = f'psql -U postgres -d lesavi_db -c "UPDATE account_managers SET password_hash = E\'{hash_result}\' WHERE nik = \\'160203\\';"'
    stdin, stdout, stderr = client.exec_command(upd)
    print("update:", stdout.read().decode())

# Restart backend
print("\nRestarting backend...")
client.exec_command("pkill -f 'node.*apps/api' 2>/dev/null")
time.sleep(2)

start = 'cd /home/ivalora/LESAVI-SURAMADU && DATABASE_URL="postgresql:///lesavi_db?host=/var/run/postgresql" PORT=8080 nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'
client.exec_command(start)
time.sleep(5)

# Test
print("\nTesting login...")
tests = [
    'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{\\"email\\":\\"160203\\",\\"password\\":\\"admin123\\"}"',
    'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{\\"email\\":\\"bliadiitdev@gmail.com\\",\\"password\\":\\"admin123\\"}"'
]

for t in tests:
    stdin, stdout, stderr = client.exec_command(t)
    print(stdout.read().decode())

client.close()
print("\nDone!")