import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Check the login route source
stdin, stdout, stderr = client.exec_command("cat /home/ivalora/LESAVI-SURAMADU/apps/api/src/features/auth/routes.ts")
print(stdout.read().decode('utf-8', errors='replace'))

client.close()