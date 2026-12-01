import os
import paramiko
import time

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Check actual hash stored
stdin, stdout, stderr = client.exec_command("psql -U postgres -d lesavi_db -t -c \"SELECT password_hash FROM account_managers WHERE nik='160203';\" | tr -d ' '")
actual_hash = stdout.read().decode().strip()
print(f"Actual hash in DB: {actual_hash}")

# Generate hash using node's bcryptjs from project directory
gen_script = '''
const bcrypt = require("bcryptjs");
bcrypt.hash("admin123", 10).then(h => process.stdout.write(h)).catch(e => process.stderr.write(e.message));
'''
# Write to file and run from project dir
stdin, stdout, stderr = client.exec_command('cd /home/ivalora/LESAVI-SURAMADU && node -e "const bcrypt=require(\\'bcryptjs\\');bcrypt.hash(\\'admin123\\',10).then(h=>process.stdout.write(h)).catch(e=>process.stderr.write(e.message))"')
node_hash = stdout.read().decode().strip()
print(f"Node bcryptjs hash: {node_hash}")

# Compare using node
compare_script = f'''
const bcrypt = require("bcryptjs");
const stored = "{actual_hash}";
const test = bcrypt.compare("admin123", stored);
test.then(r => process.stdout.write("Compare: " + r)).catch(e => process.stderr.write("Error: " + e.message));
'''
stdin, stdout, stderr = client.exec_command(f'cd /home/ivalora/LESAVI-SURAMADU && node -e "const bcrypt=require(\\'bcryptjs\\');bcrypt.compare(\\'admin123\\',\\'{actual_hash}\\').then(r=>process.stdout.write(\\'Compare: \\'+r)).catch(e=>process.stderr.write(e.message))"')
print("Compare result:", stdout.read().decode().strip())

# Update using node's hash
if node_hash and len(node_hash) > 30:
    escaped = node_hash.replace("'", "''")
    upd = f"UPDATE account_managers SET password_hash = '{escaped}' WHERE nik = '160203';"
    stdin, stdout, stderr = client.exec_command(f'psql -U postgres -d lesavi_db -c "{upd}"')
    print("Updated:", stdout.read().decode())

# Restart
print("\nRestarting backend...")
stdin, stdout, stderr = client.exec_command("pkill -f 'node.*apps/api'")
time.sleep(2)
stdin, stdout, stderr = client.exec_command(f'cd /home/ivalora/LESAVI-SURAMADU && DATABASE_URL="postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db" PORT=8080 nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &')
time.sleep(5)

# Test
print("\nTest login:")
stdin, stdout, stderr = client.exec_command('curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d \'{"email":"160203","password":"admin123"}\'')
print(stdout.read().decode())

client.close()
print("\n=== DONE ===")