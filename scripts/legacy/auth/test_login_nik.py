import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Test different login formats
tests = [
    ('NIK login', '{"nik":"160203","password":"admin123"}'),
    ('Email login', '{"email":"160203","password":"admin123"}'),
    ('Email full', '{"email":"admin@lesavi.com","password":"admin123"}'),
]

for name, data in tests:
    print(f"\nTest: {name}")
    stdin, stdout, stderr = client.exec_command(f'curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{data}"')
    print(stdout.read().decode())

# Check all accounts
print("\nAll accounts in database:")
stdin, stdout, stderr = client.exec_command('sudo -u postgres psql -d lesavi_db -c "SELECT nik, nama, email, role FROM account_managers;"')
print(stdout.read().decode())

client.close()