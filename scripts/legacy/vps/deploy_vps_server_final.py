import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
LOCAL_FILE = r"C:\Users\USER\Downloads\IVALORA-GADGET\scripts\server-vps-final.js"
REMOTE_FILE = "/home/ivalora/upload-service/server.js"

try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    sftp = client.open_sftp()
    print(f"Uploading {LOCAL_FILE} to {REMOTE_FILE}...")
    sftp.put(LOCAL_FILE, REMOTE_FILE)
    sftp.close()
    
    print("Restarting PM2 service...")
    client.exec_command("pm2 restart ivalora-upload")
    
    print("Verification: reading first 30 lines of remote server.js...")
    stdin, stdout, stderr = client.exec_command("head -n 30 /home/ivalora/upload-service/server.js")
    print(stdout.read().decode("utf-8"))
    
    client.close()
    print("Successfully updated VPS server.js and restarted service.")
except Exception as e:
    print(f"Error: {e}")
