import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

    # First, let's see the content of the problematic files to understand the conflicts
    commands = [
        ("sales_activity_conflict", "cat /home/ivalora/LESAVI-SURAMADU/lib/db/src/schema/salesActivity.ts 2>&1 | head -60"),
        ("sales_funnel_conflict", "cat /home/ivalora/LESAVI-SURAMADU/lib/db/src/schema/salesFunnel.ts 2>&1 | head -60"),
        ("api_zod_index_conflict", "cat /home/ivalora/LESAVI-SURAMADU/lib/api-zod/src/index.ts 2>&1"),
    ]

    with open('lesavi_conflicts.txt', 'w', encoding='utf-8') as f:
        f.write("=" * 60 + "\n")
        f.write("LESAVI CONFLICT FILES\n")
        f.write("=" * 60 + "\n\n")

        for name, cmd in commands:
            stdin, stdout, stderr = client.exec_command(cmd)
            output = stdout.read().decode('utf-8', errors='replace').strip()
            f.write(f"\n[{name}]\n")
            f.write("-" * 40 + "\n")
            f.write(output[:5000] if output else "No output")
            f.write("\n\n")

    client.close()
    print("Conflict files captured.")

except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()