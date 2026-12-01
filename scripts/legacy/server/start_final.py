import os
import paramiko
import time

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Kill existing process
print("Killing existing processes...")
stdin, stdout, stderr = client.exec_command("pkill -f 'node.*apps/api' 2>/dev/null")
time.sleep(2)

# Start with proper env
print("Starting backend...")
cmd = f'''cd /home/ivalora/LESAVI-SURAMADU && \
export DATABASE_URL="postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db" && \
export PORT=8080 && \
export NODE_ENV=production && \
export SESSION_SECRET="{os.environ["SESSION_SECRET"]}" && \
nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'''
stdin, stdout, stderr = client.exec_command(cmd)
print(stdout.read().decode('utf-8', errors='replace'))

time.sleep(5)

print("\nChecking status...")
stdin, stdout, stderr = client.exec_command("ps aux | grep node | grep api")
print(stdout.read().decode('utf-8', errors='replace'))

stdin, stdout, stderr = client.exec_command("ss -tlnp | grep 8080")
print(stdout.read().decode('utf-8', errors='replace'))

print("\nLog output:")
stdin, stdout, stderr = client.exec_command("tail -50 /tmp/lesavi.log")
print(stdout.read().decode('utf-8', errors='replace'))

client.close()