import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    print("Reading Nginx config...")
    stdin, stdout, stderr = client.exec_command(f"echo '{VPS_PASS}' | sudo -S cat /etc/nginx/sites-enabled/ivalora")
    print(stdout.read().decode("utf-8"))
    
    print("\nReading PM2 logs for ivalora-upload...")
    stdin, stdout, stderr = client.exec_command("pm2 logs ivalora-upload --lines 20 --nostream")
    print(stdout.read().decode("utf-8"))
    
    client.close()
except Exception as e:
    print(f"Error: {e}")
