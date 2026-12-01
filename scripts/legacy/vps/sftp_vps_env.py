import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
ENV_FILE_LOCAL = "vps.env"
with open(ENV_FILE_LOCAL, "w") as f:
    f.write("PORT=3001\n")
    f.write("UPLOAD_DIR=/var/www/ivalora/uploads\n")
    f.write("MAX_SIZE_MB=10\n")
    f.write(f"API_SECRET={os.environ['API_SECRET']}\n")

try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    sftp = client.open_sftp()
    print("Uploading .env via SFTP...")
    sftp.put(ENV_FILE_LOCAL, "/home/ivalora/upload-service/.env")
    sftp.close()
    
    print("Restarting PM2...")
    client.exec_command("pm2 restart ivalora-upload --update-env")
    
    print("Verification:")
    stdin, stdout, stderr = client.exec_command("cat /home/ivalora/upload-service/.env")
    print(stdout.read().decode("utf-8"))

    client.close()
    print("Successfully fixed .env.")
except Exception as e:
    print(f"Error: {e}")
