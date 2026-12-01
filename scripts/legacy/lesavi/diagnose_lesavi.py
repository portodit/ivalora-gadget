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
        ("lesavi_project", "ls -la /home/ivalora/LESAVI-SURAMADU/ 2>&1 | head -30"),
        ("lesavi_package", "cat /home/ivalora/LESAVI-SURAMADU/package.json 2>&1 | head -50"),
        ("lesavi_dist", "ls -la /var/www/lesavi/ 2>&1 | head -20"),
        ("pm2_status", "pm2 status 2>&1 | head -30"),
        ("check_port_8080", "curl -s -m 5 http://127.0.0.1:8080/ 2>&1 || echo 'Port 8080 not responding'"),
        ("check_port_3000", "curl -s -m 5 http://127.0.0.1:3000/ 2>&1 || echo 'Port 3000 not responding'"),
        ("lesavi_env", "cat /home/ivalora/LESAVI-SURAMADU/.env 2>&1 || echo 'No .env found'"),
        ("port_8080_process", "lsof -i :8080 2>&1 || netstat -tlnp | grep 8080 || ss -tlnp | grep 8080"),
    ]

    with open('lesavi_diagnosis.txt', 'w', encoding='utf-8') as f:
        f.write("=" * 60 + "\n")
        f.write("LESAVI BACKEND DIAGNOSIS\n")
        f.write("=" * 60 + "\n\n")

        for name, cmd in commands:
            stdin, stdout, stderr = client.exec_command(cmd)
            output = stdout.read().decode('utf-8', errors='replace').strip()
            f.write(f"\n[{name}]\n")
            f.write("-" * 40 + "\n")
            f.write(output[:3000] if output else "No output")
            f.write("\n\n")

    client.close()
    print("Lesavi diagnosis complete. Results written to lesavi_diagnosis.txt")

except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()