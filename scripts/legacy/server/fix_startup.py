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
        ("check_env", "cat /home/ivalora/LESAVI-SURAMADU/.env"),
        ("kill_node", "pkill -f 'node.*apps/api' 2>/dev/null; sleep 2"),
        ("start_with_env", f'''cd /home/ivalora/LESAVI-SURAMADU && \
export DATABASE_URL="postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db" && \
export PORT=8080 && \
export NODE_ENV=production && \
nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'''),
        ("wait", "sleep 5"),
        ("check", "ps aux | grep node | grep api"),
        ("port", "ss -tlnp | grep 8080"),
        ("log", "tail -30 /tmp/lesavi.log"),
        ("test", "curl -s http://127.0.0.1:8080/api/health 2>&1 || echo 'No health endpoint'"),
    ]

    with open('lesavi_fixed_start.txt', 'w', encoding='utf-8') as f:
        for name, cmd in commands:
            stdin, stdout, stderr = client.exec_command(cmd)
            output = stdout.read().decode('utf-8', errors='replace').strip()
            f.write(f"[{name}]\n{output}\n\n")

    client.close()
    print("Done")

except Exception as e:
    print(f"Error: {e}")