import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    print("Finding all server.js files...")
    stdin, stdout, stderr = client.exec_command("find / -name 'server.js' -path '*/upload-service/*' 2>/dev/null")
    print(stdout.read().decode("utf-8"))

    print("\nChecking running node processes...")
    stdin, stdout, stderr = client.exec_command("ps aux | grep node")
    print(stdout.read().decode("utf-8"))

    print("\nChecking sudo pm2 status...")
    stdin, stdout, stderr = client.exec_command(f"echo '{VPS_PASS}' | sudo -S pm2 status")
    print(stdout.read().decode("utf-8"))

    client.close()
except Exception as e:
    print(f"Error: {e}")
