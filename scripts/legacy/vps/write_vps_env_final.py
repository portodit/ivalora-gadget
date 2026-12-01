import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
ENV_CONTENT = f"""PORT=3001
UPLOAD_DIR=/var/www/ivalora/uploads
MAX_SIZE_MB=10
API_SECRET={os.environ["API_SECRET"]}
"""

try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    print("Writing correct .env to VPS...")
    # Use echo to write the file, handle possible escapes
    client.exec_command(f'echo "{ENV_CONTENT}" > /home/ivalora/upload-service/.env')
    
    print("Restarting PM2 with new .env...")
    # PM2 doesn't always read .env automatically without --update-env or specific config
    # But since we are using 'node server.js' via PM2, we might need dotenv if it's not installed
    # Let's check if server.js uses require('dotenv').config()
    
    client.exec_command("pm2 restart ivalora-upload --update-env")
    
    print("Verifying .env content...")
    stdin, stdout, stderr = client.exec_command("cat /home/ivalora/upload-service/.env")
    print(stdout.read().decode("utf-8"))

    client.close()
    print("Done.")
except Exception as e:
    print(f"Error: {e}")
