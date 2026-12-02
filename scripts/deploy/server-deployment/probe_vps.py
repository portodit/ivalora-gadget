"""Probe VPS 210.79.190.214 (read-only) untuk memetakan kondisi server sebelum setup CI/CD."""
import io
import os
import sys

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vps_credentials import load_vps_credentials

try:
    import paramiko
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "paramiko"])
    import paramiko

HOST, USER, PWD = load_vps_credentials()

CHECKS = [
    ("os-release", "cat /etc/os-release | head -3"),
    ("uname", "uname -a"),
    ("whoami-groups", "whoami; id"),
    ("sudo?", "sudo -n true 2>&1; echo rc=$?"),
    ("nginx", "which nginx && nginx -v 2>&1 || echo 'no nginx'"),
    ("node", "which node && node -v || echo 'no node'"),
    ("npm", "which npm && npm -v || echo 'no npm'"),
    ("pm2", "which pm2 && pm2 list 2>&1 | head -20 || echo 'no pm2'"),
    ("python3", "which python3 && python3 -V"),
    ("git", "which git && git --version"),
    ("www dirs", "ls -la /var/www/ 2>&1"),
    ("ivalora dir", "ls -la /var/www/ivalora/ 2>&1 || echo 'not exist'"),
    ("nginx sites", "ls -la /etc/nginx/sites-enabled/ 2>&1 || echo 'none'"),
    ("listening ports", "ss -tlnp 2>/dev/null | head -20 || netstat -tlnp 2>&1 | head -20"),
    ("docker", "which docker && docker ps 2>&1 | head -10 || echo 'no docker'"),
    ("supabase local", "ls -la /home/$(whoami)/supabase 2>&1 | head -5; ls -la /opt/supabase 2>&1 | head -5"),
    ("home", "ls -la ~ 2>&1 | head -25"),
    ("disk", "df -h / | tail -2"),
    ("mem", "free -h | head -3"),
    ("sshd port", "grep -E '^(Port|ListenAddress)' /etc/ssh/sshd_config 2>&1; ss -tln | grep -E ':22 ' || echo '22 via default'"),
    ("cron", "crontab -l 2>&1 | head -10"),
]


def main():
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    print(f"Connecting to {HOST} as {USER}...")
    try:
        client.connect(HOST, username=USER, password=PWD, timeout=30, banner_timeout=30, auth_timeout=30)
    except Exception as e:
        print(f"CONNECT FAILED: {type(e).__name__}: {e}")
        sys.exit(1)
    print("Connected OK\n")

    for label, cmd in CHECKS:
        print(f"=== {label} ===")
        try:
            _, stdout, stderr = client.exec_command(cmd, timeout=30)
            out = stdout.read().decode("utf-8", errors="replace").strip()
            err = stderr.read().decode("utf-8", errors="replace").strip()
            rc = stdout.channel.recv_exit_status()
            if out:
                print(out[:900])
            if err:
                print("[stderr]", err[:400])
            print(f"[rc={rc}]\n")
        except Exception as e:
            print(f"[error] {type(e).__name__}: {e}\n")

    client.close()


if __name__ == "__main__":
    main()
