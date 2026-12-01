import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    print("Stopping the ghost root process...")
    client.exec_command(f"echo '{VPS_PASS}' | sudo -S pm2 delete ivalora-upload")
    client.exec_command(f"echo '{VPS_PASS}' | sudo -S pm2 save")
    
    print("Starting fresh process as 'ivalora' user...")
    client.exec_command("cd /home/ivalora/upload-service && pm2 start server.js --name ivalora-upload")
    client.exec_command("pm2 save")

    print("\nVerifying current PM2 status...")
    stdin, stdout, stderr = client.exec_command("pm2 status")
    print(stdout.read().decode("utf-8"))

    print("\n--- Verifying with local curl (on VPS) ---")
    stdin, stdout, stderr = client.exec_command("curl -I -X OPTIONS http://localhost:3001/ -H 'Origin: http://localhost:8080'")
    print(stdout.read().decode("utf-8"))

    client.close()
    print("Final fix completed.")
except Exception as e:
    print(f"Error: {e}")
