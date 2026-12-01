import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

    commands = [
        ("check_node", "ps aux | grep node | grep api"),
        ("check_port", "ss -tlnp | grep 8080"),
        ("start_cmd", "cd /home/ivalora/LESAVI-SURAMADU && bash -c 'source .env && nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'"),
        ("wait_check", "sleep 5"),
        ("check_started", "ps aux | grep node | grep api"),
        ("backend_log", "tail -50 /tmp/lesavi.log"),
    ]

    with open('lesavi_backend.txt', 'w', encoding='utf-8') as f:
        for name, cmd in commands:
            stdin, stdout, stderr = client.exec_command(cmd)
            output = stdout.read().decode('utf-8', errors='replace').strip()
            f.write(f"[{name}]\n{output}\n\n")

    client.close()
    print("Done")

except Exception as e:
    print(f"Error: {e}")