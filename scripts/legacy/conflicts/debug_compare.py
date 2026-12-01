import os
import paramiko
import time

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Check the actual column names in the database
print("Checking column names:")
stdin, stdout, stderr = client.exec_command('psql -U postgres -d lesavi_db -c "\\d account_managers"')
print(stdout.read().decode())

# Check what bcrypt compare actually does vs the hash
# The issue might be that bcryptjs uses $2a$ prefix but Python bcrypt generates $2b$
print("\nChecking hash format in DB:")
stdin, stdout, stderr = client.exec_command("psql -U postgres -d lesavi_db -c \"SELECT password_hash FROM account_managers WHERE nik='160203';\"")
hash_in_db = stdout.read().decode().strip()
print(f"Hash in DB: {hash_in_db[:60]}...")

# The bcryptjs compare should work with $2b$ hashes
# Let me check if there's an issue with the password_verify
print("\nChecking comparePassword function in node...")
test_script = '''
const bcrypt = require("bcryptjs");
// Hash stored in DB
const storedHash = "$2b$12$er0e9AV1/WyvQ7/j.utD7OEWdeUhqEeuaruDJMubTIXamh7oIdXqi";
// Test password
bcrypt.compare("admin123", storedHash).then(result => {
  process.stdout.write("Compare result: " + result);
}).catch(e => {
  process.stderr.write("Error: " + e.message);
});
'''
stdin, stdout, stderr = client.exec_command(f'echo \'{test_script}\' > /tmp/test_compare.js && cd /home/ivalora/LESAVI-SURAMADU && node /tmp/test_compare.js')
print(stdout.read().decode())
print(stderr.read().decode())

client.close()
print("\n=== DONE ===")