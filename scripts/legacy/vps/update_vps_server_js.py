import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    # 1. Update server.js to use x-api-key instead of x-api-secret (no underscores)
    print("Updating server.js to use x-api-key and adding debug logs...")
    update_cmd = """
sed -i "s/req.headers\['x-api-secret'\]/req.headers['x-api-key'] || req.headers['x-api-secret']/" /home/ivalora/upload-service/server.js
sed -i "/const authCheck = (req, res, next) => {/a \  console.log('Headers:', JSON.stringify(req.headers));" /home/ivalora/upload-service/server.js
"""
    client.exec_command(update_cmd)
    
    # 2. Restart PM2 service
    print("Restarting PM2 service...")
    client.exec_command("pm2 restart ivalora-upload")
    
    print("Done updating VPS.")
    client.close()
except Exception as e:
    print(f"Error: {e}")
