import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

    # Find all files with merge conflicts
    commands = [
        ("find_conflicts", "grep -r '<<<<<<<' /home/ivalora/LESAVI-SURAMADU/ 2>/dev/null | grep -v node_modules | head -50"),
    ]

    with open('find_conflicts.txt', 'w', encoding='utf-8') as f:
        for name, cmd in commands:
            stdin, stdout, stderr = client.exec_command(cmd)
            output = stdout.read().decode('utf-8', errors='replace').strip()
            f.write(f"\n[{name}]\n")
            f.write(output)

    client.close()
    print("Found conflicts.")

except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()