import os
import paramiko
import bcrypt

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Generate new password hash
password = os.environ["ADMIN_PASSWORD"]
salt = bcrypt.gensalt()
hash = bcrypt.hashpw(password.encode(), salt).decode()
escaped_hash = hash.replace("'", "''")

print("Updating password for bliadiitdev@gmail.com...")
update = "UPDATE account_managers SET password_hash = '" + escaped_hash + "' WHERE email = 'bliadiitdev@gmail.com';"
cmd = 'sudo -u postgres psql -d lesavi_db -c "' + update + '"'
stdin, stdout, stderr = client.exec_command(cmd)
print("Update:", stdout.read().decode())

# Test login
print("\nTest login with bliadiitdev@gmail.com / admin123:")
login_cmd = 'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{\\"email\\":\\"bliadiitdev@gmail.com\\",\\"password\\":\\"admin123\\"}"'
stdin, stdout, stderr = client.exec_command(login_cmd)
print(stdout.read().decode())

# Also test with NIK 160203 (should work since same email)
print("\nTest login with 160203 / admin123:")
login_cmd2 = 'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{\\"email\\":\\"160203\\",\\"password\\":\\"admin123\\"}"'
stdin, stdout, stderr = client.exec_command(login_cmd2)
print(stdout.read().decode())

client.close()
print("\nDone!")