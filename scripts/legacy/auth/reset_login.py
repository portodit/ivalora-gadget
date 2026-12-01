import os
import paramiko
import time

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Check current .env
print("Current .env:")
stdin, stdout, stderr = client.exec_command("cat /home/ivalora/LESAVI-SURAMADU/.env")
print(stdout.read().decode())

# Generate hash manually using node by writing to a file
print("\nGenerating hash via node...")
node_script = "const bcrypt = require('bcryptjs'); bcrypt.hash('admin123', 10).then(h => { require('fs').writeFileSync('/tmp/hash.txt', h); console.log('Generated:', h.substring(0,20)); }).catch(e => console.log('Error:', e.message));"
stdin, stdout, stderr = client.exec_command(f'echo "{node_script}" > /tmp/gen.js && cd /home/ivalora/LESAVI-SURAMADU && node /tmp/gen.js')
print(stdout.read().decode())

# Read hash
stdin, stdout, stderr = client.exec_command("cat /tmp/hash.txt 2>/dev/null")
hash_result = stdout.read().decode().strip()
print(f"Hash: '{hash_result}'")

if hash_result and len(hash_result) > 30:
    print("\nUpdating database with new hash...")
    escaped = hash_result.replace("'", "''")
    upd = f"UPDATE account_managers SET password_hash = '{escaped}' WHERE nik = '160203' OR email = 'bliadiitdev@gmail.com';"
    cmd = 'psql -U postgres -d lesavi_db -c "' + upd + '"'
    stdin, stdout, stderr = client.exec_command(cmd)
    print(stdout.read().decode())

    # Verify update
    stdin, stdout, stderr = client.exec_command("psql -U postgres -d lesavi_db -c \"SELECT nik, email, substring(password_hash,1,20) as pwhash FROM account_managers WHERE nik='160203';\"")
    print("\nVerification:")
    print(stdout.read().decode())

# Start backend with correct DATABASE_URL
print("\nStarting backend with correct DATABASE_URL...")
stdin, stdout, stderr = client.exec_command("pkill -f 'node.*apps/api' 2>/dev/null; sleep 2")
time.sleep(2)

start = f'cd /home/ivalora/LESAVI-SURAMADU && export DATABASE_URL="postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db" && export PORT=8080 && nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'
stdin, stdout, stderr = client.exec_command(start)
print("Backend starting...")
time.sleep(5)

# Test
print("\nTest login:")
stdin, stdout, stderr = client.exec_command('curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d \'{"email":"160203","password":"admin123"}\'')
print(stdout.read().decode())

client.close()
print("\n=== DONE ===")