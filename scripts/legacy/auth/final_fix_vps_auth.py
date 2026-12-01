import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    sftp = client.open_sftp()
    print("Uploading .env to temp location...")
    sftp.put("vps.env", "/home/ivalora/vps.env.tmp")
    sftp.close()
    
    print("Moving to final location and restarting...")
    client.exec_command(f"echo '{VPS_PASS}' | sudo -S mv /home/ivalora/vps.env.tmp /home/ivalora/upload-service/.env")
    client.exec_command(f"echo '{VPS_PASS}' | sudo -S chown ivalora:ivalora /home/ivalora/upload-service/.env")
    
    # Check if server.js needs dotenv
    print("Checking if server.js needs dotenv...")
    stdin, stdout, stderr = client.exec_command("grep 'dotenv' /home/ivalora/upload-service/server.js")
    if not stdout.read().decode("utf-8"):
        print("Adding dotenv support to server.js...")
        client.exec_command("sed -i '1i require(\"dotenv\").config();' /home/ivalora/upload-service/server.js")
        client.exec_command("cd /home/ivalora/upload-service && npm install dotenv")

    client.exec_command("pm2 restart ivalora-upload --update-env")
    
    print("Final Verification of .env:")
    stdin, stdout, stderr = client.exec_command("cat /home/ivalora/upload-service/.env")
    print(stdout.read().decode("utf-8"))

    client.close()
    print("Fixed and Restarted.")
except Exception as e:
    print(f"Error: {e}")
