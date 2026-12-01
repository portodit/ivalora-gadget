import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    # Update CORS headers in server.js to allow x-api-key and X-Api-Key
    print("Updating CORS headers in server.js...")
    update_cmd = """
sed -i "s/Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Api-Secret/Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Api-Secret, x-api-key, X-Api-Key/" /home/ivalora/upload-service/server.js
"""
    client.exec_command(update_cmd)
    
    # Restart PM2 service
    print("Restarting PM2 service...")
    client.exec_command("pm2 restart ivalora-upload")
    
    print("Done updating VPS CORS settings.")
    client.close()
except Exception as e:
    print(f"Error: {e}")
