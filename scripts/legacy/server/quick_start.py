import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Kill existing
client.exec_command("pkill -f 'node.*apps/api' 2>/dev/null")

# Start with inline env
cmd = (
    'cd /home/ivalora/LESAVI-SURAMADU && '
    f'DATABASE_URL="postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db" '
    f'PORT=8080 NODE_ENV=production SESSION_SECRET="{os.environ["SESSION_SECRET"]}" '
    'nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'
)
client.exec_command(cmd)

# Wait and check
import time
time.sleep(6)

stdin, stdout, stderr = client.exec_command("ps aux | grep node | grep api")
print(stdout.read().decode('utf-8', errors='replace'))

stdin, stdout, stderr = client.exec_command("ss -tlnp | grep 8080")
print(stdout.read().decode('utf-8', errors='replace'))

stdin, stdout, stderr = client.exec_command("tail -50 /tmp/lesavi.log")
print(stdout.read().decode('utf-8', errors='replace'))

client.close()
print("\nBackend startup attempted.")