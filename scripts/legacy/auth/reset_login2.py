import os
import paramiko
import time

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Write node script to file using cat with heredoc
print("Writing node script...")
script = 'const bcrypt = require("bcryptjs"); bcrypt.hash("admin123", 10).then(h => { require("fs").writeFileSync("/tmp/hash.txt", h); process.stdout.write("HASH:" + h); }).catch(e => { process.stderr.write("ERR:" + e.message); });'

# Use printf instead of echo
stdin, stdout, stderr = client.exec_command('printf \'%s\\n\' \'' + script.replace('"', '\\"') + '\' > /tmp/gen.js')
print("write result:", stdout.read().decode())

# Actually let's use a different approach - escape the double quotes
stdin, stdout, stderr = client.exec_command('cat > /tmp/gen.js << \'ENDOFSCRIPT\'' + '\n' + 'const bcrypt = require("bcryptjs");\nbcrypt.hash("admin123", 10).then(h => {\n  require("fs").writeFileSync("/tmp/hash.txt", h);\n  process.stdout.write("HASH:" + h);\n}).catch(e => {\n  process.stderr.write("ERR:" + e.message);\n});\nENDOFSCRIPT')
print("heredoc result:", stdout.read().decode())

# Run the script
print("\nRunning hash generator...")
stdin, stdout, stderr = client.exec_command('cd /home/ivalora/LESAVI-SURAMADU && node /tmp/gen.js')
output = stdout.read().decode().strip()
err = stderr.read().decode().strip()
print("stdout:", output)
print("stderr:", err)

# Read the hash file
stdin, stdout, stderr = client.exec_command("cat /tmp/hash.txt 2>/dev/null || echo 'no file'")
hash_result = stdout.read().decode().strip()
print("hash from file:", repr(hash_result))

if hash_result and len(hash_result) > 30:
    print("\nUpdating database...")
    escaped = hash_result.replace("'", "''")
    upd = 'psql -U postgres -d lesavi_db -c "UPDATE account_managers SET password_hash = E' + "'" + escaped + "'" + ' WHERE nik = '\''160203'\''"'
    stdin, stdout, stderr = client.exec_command(upd)
    print("update:", stdout.read().decode())

# Restart backend
print("\nRestarting backend...")
stdin, stdout, stderr = client.exec_command("pkill -f 'node.*apps/api'; sleep 2")
time.sleep(2)

start = f'cd /home/ivalora/LESAVI-SURAMADU && DATABASE_URL="postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db" PORT=8080 nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'
stdin, stdout, stderr = client.exec_command(start)
time.sleep(5)

# Test
print("\nTest login:")
stdin, stdout, stderr = client.exec_command('curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d \'{"email":"160203","password":"admin123"}\'')
print(stdout.read().decode())

client.close()
print("\n=== DONE ===")