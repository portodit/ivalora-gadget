import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
LOCAL_FILE = r"C:\Users\USER\Downloads\IVALORA-GADGET\scripts\server-vps-ultimate.js"
REMOTE_TMP = "/home/ivalora/server-vps-ultimate.js"
REMOTE_FINAL = "/home/ivalora/upload-service/server.js"

try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    sftp = client.open_sftp()
    print("Uploading ultimate server.js...")
    sftp.put(LOCAL_FILE, REMOTE_TMP)
    sftp.close()
    
    print("Replacing and restarting...")
    client.exec_command(f"echo '{VPS_PASS}' | sudo -S mv {REMOTE_TMP} {REMOTE_FINAL}")
    client.exec_command(f"echo '{VPS_PASS}' | sudo -S chown ivalora:ivalora {REMOTE_FINAL}")
    
    # Ensure dependencies
    client.exec_command("cd /home/ivalora/upload-service && npm install dotenv express multer uuid sharp")
    
    # Restart
    client.exec_command("pm2 delete ivalora-upload")
    client.exec_command("cd /home/ivalora/upload-service && pm2 start server.js --name ivalora-upload")
    client.exec_command("pm2 save")
    
    client.close()
    print("Ultimate Deployment Finished.")
except Exception as e:
    print(f"Error: {e}")
