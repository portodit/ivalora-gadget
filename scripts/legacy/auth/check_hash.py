import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Check current password hashes
stdin, stdout, stderr = client.exec_command('sudo -u postgres psql -d lesavi_db -c "SELECT nik, email, password_hash FROM account_managers WHERE email IN (\'bliadiitdev@gmail.com\', \'admin@lesavi.com\', \'160203\', \'admin\');"')
print("Current password hashes:")
print(stdout.read().decode())

# Use bcryptjs to create a proper hash
stdin, stdout, stderr = client.exec_command('cd /home/ivalora/LESAVI-SURAMADU && node -e "const bcrypt = require(\'bcryptjs\'); bcrypt.hash(\'admin123\', 10).then(h => console.log(h));"')
print("\nbcryptjs hash:")
print(stdout.read().decode())

client.close()