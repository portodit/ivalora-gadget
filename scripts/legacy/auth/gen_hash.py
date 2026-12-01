import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Write a script to generate hash
script = '''
const bcrypt = require('bcryptjs');
bcrypt.hash('admin123', 10)
  .then(h => {
    console.log('HASH:' + h);
  })
  .catch(e => {
    console.error('ERROR:' + e.message);
  });
'''

# Write script to file
stdin, stdout, stderr = client.exec_command(f'cat > /tmp/genhash.js << \'ENDSCRIPT\'\n{script}\nENDSCRIPT')
print("Script write:", stdout.read().decode())

# Run script
stdin, stdout, stderr = client.exec_command('cd /home/ivalora/LESAVI-SURAMADU && node /tmp/genhash.js')
result = stdout.read().decode().strip()
print(f"Result: {result}")

if result.startswith('HASH:'):
    hash = result[5:]
    print(f"Got hash: {hash[:50]}...")

    # Update database
    escaped_hash = hash.replace("'", "''")
    update = f"UPDATE account_managers SET password_hash = '{escaped_hash}' WHERE nik = '160203';"
    cmd = 'sudo -u postgres psql -d lesavi_db -c "' + update + '"'
    stdin, stdout, stderr = client.exec_command(cmd)
    print("DB Update:", stdout.read().decode())

client.close()
print("Done")