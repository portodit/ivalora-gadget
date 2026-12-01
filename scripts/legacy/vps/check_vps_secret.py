import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)
    
    stdin, stdout, stderr = client.exec_command("cat /home/ivalora/upload-service/.env")
    env_content = stdout.read().decode("utf-8")
    
    print("Content of .env on VPS:")
    print(env_content)
    
    client.close()
except Exception as e:
    print(f"Error: {e}")
