import os
import paramiko
import time

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

    # Kill any existing node processes for lesavi
    commands = [
        # Kill any existing processes on port 8080
        ("kill_port", "pkill -f 'node.*apps/api' 2>/dev/null; sleep 2; echo 'Killed existing processes'"),

        # Start the backend directly with nohup
        ("start_backend", "cd /home/ivalora/LESAVI-SURAMADU && export $(cat .env | grep -v '^#' | grep '=' | xargs) > /dev/null 2>&1 && nohup node apps/api/dist/index.mjs > /tmp/lesavi-backend.log 2>&1 &"),
        ("check_start", "sleep 3 && ps aux | grep node | grep api"),
        ("check_port", "ss -tlnp | grep 8080"),
        ("test_backend", "curl -s -m 5 http://127.0.0.1:8080/api/health 2>&1 || curl -s -m 5 http://127.0.0.1:8080/auth/login 2>&1 | head -5"),
        ("backend_log", "tail -30 /tmp/lesavi-backend.log 2>/dev/null || echo 'No log yet'"),
    ]

    with open('lesavi_start_backend.txt', 'w', encoding='utf-8') as f:
        f.write("=" * 60 + "\n")
        f.write("LESAVI BACKEND STARTUP\n")
        f.write("=" * 60 + "\n\n")

        for name, cmd in commands:
            stdin, stdout, stderr = client.exec_command(cmd)
            output = stdout.read().decode('utf-8', errors='replace').strip()
            f.write(f"\n[{name}]\n")
            f.write("-" * 40 + "\n")
            f.write(output[:3000] if output else "No output")
            f.write("\n\n")

    client.close()
    print("Backend startup complete.")

except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()