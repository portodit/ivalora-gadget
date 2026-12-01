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
        ("lesavi_apps", "ls -la /home/ivalora/LESAVI-SURAMADU/apps/ 2>&1"),
        ("lesavi_main_app", "cat /home/ivalora/LESAVI-SURAMADU/apps/*/package.json 2>&1 | head -60"),
        ("ecosystem_config", "cat /home/ivalora/LESAVI-SURAMADU/ecosystem.config.cjs 2>&1"),
        ("start_attempt", "cd /home/ivalora/LESAVI-SURAMADU && PORT=8080 node apps/*/dist/*.js 2>&1 &"),
    ]

    with open('lesavi_start.txt', 'w', encoding='utf-8') as f:
        f.write("=" * 60 + "\n")
        f.write("LESAVI STARTUP DIAGNOSIS\n")
        f.write("=" * 60 + "\n\n")

        for name, cmd in commands:
            stdin, stdout, stderr = client.exec_command(cmd)
            output = stdout.read().decode('utf-8', errors='replace').strip()
            f.write(f"\n[{name}]\n")
            f.write("-" * 40 + "\n")
            f.write(output[:3000] if output else "No output")
            f.write("\n\n")

    client.close()
    print("Start diagnosis complete.")

except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()