import os
import sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
def run(client, cmd, sudo_pass=None):
    full = f"echo '{sudo_pass}' | sudo -S bash -c \"{cmd}\" 2>&1" if sudo_pass else cmd
    _, stdout, _ = client.exec_command(full, timeout=15)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    stdout.channel.recv_exit_status()
    print(out[:800])
    return out

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=15)

print("=== UFW full status ===")
run(client, "ufw status verbose", sudo_pass=VPS_PASS)

print("\n=== iptables INPUT chain ===")
run(client, "iptables -L INPUT -n --line-numbers", sudo_pass=VPS_PASS)

print("\n=== ss detail port 80 ===")
run(client, "ss -tlnp sport = :80")

print("\n=== nginx listen config ===")
run(client, "grep -n 'listen' /etc/nginx/sites-enabled/ivalora")

print("\n=== test curl from VPS to itself via external IP ===")
run(client, "curl -s -o /dev/null -w '%{http_code}' --connect-timeout 5 http://103.183.74.104/ 2>&1")

client.close()
