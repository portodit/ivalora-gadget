import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Generate hash using bcryptjs in node
stdin, stdout, stderr = client.exec_command('cd /home/ivalora/LESAVI-SURAMADU && node -e "const bcrypt = require(\'bcryptjs\'); bcrypt.hash(\'admin123\', 10).then(h => console.log(h));"')
hash = stdout.read().decode().strip()
print(f"Generated hash: {hash}")

# Update the account
escaped_hash = hash.replace("'", "''")
update = f"UPDATE account_managers SET password_hash = '{escaped_hash}' WHERE email = 'bliadiitdev@gmail.com';"
cmd = 'sudo -u postgres psql -d lesavi_db -c "' + update + '"'
stdin, stdout, stderr = client.exec_command(cmd)
print("Update result:", stdout.read().decode())

# Test login
print("\nTest login:")
login_cmd = 'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{\\"email\\":\\"bliadiitdev@gmail.com\\",\\"password\\":\\"admin123\\"}"'
stdin, stdout, stderr = client.exec_command(login_cmd)
print(stdout.read().decode())

client.close()
print("\nDone!")