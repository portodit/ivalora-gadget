import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    print("Reading .env on VPS again...")
    stdin, stdout, stderr = client.exec_command("cat /home/ivalora/upload-service/.env")
    env_content = stdout.read().decode("utf-8")
    print(env_content)

    print("\nForce restarting PM2 with update-env...")
    # --update-env is key here to refresh process.env
    client.exec_command("pm2 restart ivalora-upload --update-env")
    
    print("Done.")
    client.close()
except Exception as e:
    print(f"Error: {e}")
