import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
LOCAL_FILE = r"C:\Users\USER\Downloads\IVALORA-GADGET\scripts\server-vps-final.js"
REMOTE_TMP = "/home/ivalora/server.js.tmp"
REMOTE_FINAL = "/home/ivalora/upload-service/server.js"

try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    sftp = client.open_sftp()
    print(f"Uploading {LOCAL_FILE} to {REMOTE_TMP}...")
    sftp.put(LOCAL_FILE, REMOTE_TMP)
    sftp.close()
    
    print(f"Moving {REMOTE_TMP} to {REMOTE_FINAL} using sudo...")
    # Using echo to provide password for sudo
    client.exec_command(f"echo '{VPS_PASS}' | sudo -S mv {REMOTE_TMP} {REMOTE_FINAL}")
    client.exec_command(f"echo '{VPS_PASS}' | sudo -S chown ivalora:ivalora {REMOTE_FINAL}")
    
    print("Restarting PM2 service...")
    client.exec_command("pm2 restart ivalora-upload")
    
    print("Verification: reading headers part of remote server.js...")
    stdin, stdout, stderr = client.exec_command(f"grep -A 5 'Access-Control-Allow-Headers' {REMOTE_FINAL}")
    print(stdout.read().decode("utf-8"))
    
    client.close()
    print("Successfully updated VPS server.js via temp file and restarted service.")
except Exception as e:
    print(f"Error: {e}")
