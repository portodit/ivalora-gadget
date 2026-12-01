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
        ("start_script", "cat /home/ivalora/LESAVI-SURAMADU/start-api.sh 2>&1 || echo 'File not found'"),
        ("api_dist", "ls -la /home/ivalora/LESAVI-SURAMADU/apps/api/dist/ 2>&1 || echo 'No dist folder'"),
        ("kill_pm2", "pm2 kill 2>&1"),
        ("build_api", "cd /home/ivalora/LESAVI-SURAMADU && pnpm run build 2>&1 | tail -50"),
    ]

    with open('lesavi_fix.txt', 'w', encoding='utf-8') as f:
        f.write("=" * 60 + "\n")
        f.write("LESAVI FIX ATTEMPT\n")
        f.write("=" * 60 + "\n\n")

        for name, cmd in commands:
            stdin, stdout, stderr = client.exec_command(cmd)
            output = stdout.read().decode('utf-8', errors='replace').strip()
            f.write(f"\n[{name}]\n")
            f.write("-" * 40 + "\n")
            f.write(output[:4000] if output else "No output")
            f.write("\n\n")

    client.close()
    print("Fix attempt complete.")

except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()