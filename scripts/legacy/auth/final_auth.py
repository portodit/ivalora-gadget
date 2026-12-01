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
print("Step 1: Fix PostgreSQL authentication to trust mode...")
cmd1 = 'sudo sed -i \'s/md5/trust/g; s/scram-sha-256/trust/g; s/password/trust/g\' /etc/postgresql/*/pg_hba.conf 2>/dev/null || sudo sed -i \'s/md5/trust/g; s/scram-sha-256/trust/g; s/password/trust/g\' /var/lib/pgsql/data/pg_hba.conf 2>/dev/null; echo "done"'
stdin, stdout, stderr = client.exec_command(cmd1)
print(stdout.read().decode())

stdin, stdout, stderr = client.exec_command("sudo systemctl reload postgresql; echo reloaded")
print(stdout.read().decode())

time.sleep(1)

# Generate hash using node
print("\nStep 2: Generate bcrypt hash via node...")
hash_script = 'cd /home/ivalora/LESAVI-SURAMADU && node -e "const b=require(\'bcryptjs\');b.hash(\'admin123\',10).then(h=>process.stdout.write(h)).catch(e=>process.stderr.write(e.message))"'
stdin, stdout, stderr = client.exec_command(hash_script)
hash_result = stdout.read().decode().strip()
print(f"Hash result: '{hash_result}'")

if hash_result and len(hash_result) > 30:
    print("\nStep 3: Update password in database...")
    # Use COPY instead of direct update to avoid escaping issues
    cmd2 = 'psql -U postgres -d lesavi_db << EOF\nUPDATE account_managers SET password_hash = $$' + hash_result + '$$ WHERE nik = \'160203\';\nEOF'
    stdin, stdout, stderr = client.exec_command(cmd2)
    print("DB update:", stdout.read().decode())

# Kill existing backend
print("\nStep 4: Restart backend...")
stdin, stdout, stderr = client.exec_command("pkill -f 'node.*apps/api' 2>/dev/null; sleep 2; echo killed")
print(stdout.read().decode())

start = 'cd /home/ivalora/LESAVI-SURAMADU && DATABASE_URL="postgresql:///lesavi_db?host=/var/run/postgresql" PORT=8080 nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'
stdin, stdout, stderr = client.exec_command(start)
print("started")
time.sleep(5)

# Test login
print("\nStep 5: Test login...")
test1 = 'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d \'{"email":"160203","password":"admin123"}\''
stdin, stdout, stderr = client.exec_command(test1)
print("NIK 160203:", stdout.read().decode())

test2 = 'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d \'{"email":"bliadiitdev@gmail.com","password":"admin123"}\''
stdin, stdout, stderr = client.exec_command(test2)
print("Email:", stdout.read().decode())

client.close()
print("\n=== DONE ===")