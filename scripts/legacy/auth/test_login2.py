import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Test login with different field names
print("Test 1: With email field")
stdin, stdout, stderr = client.exec_command("curl -s -X POST http://127.0.0.1:8080/api/auth/login -H 'Content-Type: application/json' -d '{\"email\":\"160203\",\"password\":\"admin123\"}'")
print(stdout.read().decode('utf-8', errors='replace'))

print("\nTest 2: With both email and nik")
stdin, stdout, stderr = client.exec_command("curl -s -X POST http://127.0.0.1:8080/api/auth/login -H 'Content-Type: application/json' -d '{\"email\":\"160203\",\"nik\":\"160203\",\"password\":\"admin123\"}'")
print(stdout.read().decode('utf-8', errors='replace'))

print("\nTest 3: Check available auth routes")
stdin, stdout, stderr = client.exec_command("grep -r 'router\\|login' /home/ivalora/LESAVI-SURAMADU/apps/api/src/features/auth/ 2>/dev/null | head -30")
print(stdout.read().decode('utf-8', errors='replace'))

client.close()