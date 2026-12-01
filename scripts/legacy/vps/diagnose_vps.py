import os
import paramiko
import sys

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

    # Write output to file to avoid encoding issues
    commands = [
        ("nginx_status", "systemctl status nginx --no-pager 2>&1 | head -30"),
        ("nginx_error_log", "tail -30 /var/log/nginx/error.log 2>&1"),
        ("node_processes", "ps aux | grep node 2>&1 | grep -v grep"),
        ("listening_ports", "ss -tlnp 2>&1"),
        ("supervisor_status", "supervisorctl status 2>&1"),
        ("project_dirs", "ls -la /home/ivalora/ 2>&1"),
        ("test_backend", "curl -s -m 5 http://127.0.0.1:3000/ 2>&1 || curl -s -m 5 http://127.0.0.1:3001/ 2>&1 || echo 'Backend not responding'"),
        ("nginx_config", "cat /etc/nginx/sites-enabled/* 2>&1 | head -80"),
        ("lesavi_nginx", "cat /etc/nginx/sites-enabled/lesavi* 2>&1 || cat /etc/nginx/conf.d/*lesavi* 2>&1 || echo 'No lesavi nginx config'"),
    ]

    results = {}
    for name, cmd in commands:
        stdin, stdout, stderr = client.exec_command(cmd)
        results[name] = stdout.read().decode('utf-8', errors='replace').strip()

    client.close()

    # Write to file
    with open('vps_diagnosis.txt', 'w', encoding='utf-8') as f:
        f.write("=" * 60 + "\n")
        f.write("VPS DIAGNOSIS - 502 Bad Gateway\n")
        f.write("=" * 60 + "\n\n")

        for name, output in results.items():
            f.write(f"\n[{name}]\n")
            f.write("-" * 40 + "\n")
            f.write(output[:3000] if output else "No output")
            f.write("\n\n")

    print("Diagnosis complete. Results written to vps_diagnosis.txt")

except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()