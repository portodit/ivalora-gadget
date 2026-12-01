import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    print("Checking PM2 env for ivalora-upload...")
    stdin, stdout, stderr = client.exec_command("pm2 env ivalora-upload")
    print(stdout.read().decode("utf-8"))
    
    print("\nChecking .env again with sudo...")
    stdin, stdout, stderr = client.exec_command(f"echo '{VPS_PASS}' | sudo -S cat /home/ivalora/upload-service/.env")
    print(stdout.read().decode("utf-8"))

    print("\nChecking server.js default secret...")
    stdin, stdout, stderr = client.exec_command("grep 'API_SECRET =' /home/ivalora/upload-service/server.js")
    print(stdout.read().decode("utf-8"))
    
    client.close()
except Exception as e:
    print(f"Error: {e}")
