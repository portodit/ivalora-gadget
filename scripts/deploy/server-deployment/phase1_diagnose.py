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
    rc  = stdout.channel.recv_exit_status()
    print(f"[{rc}] {out[:600]}")
    return out, rc

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=15)
print("Connected!")

print("\n--- nginx status ---")
run(client, "systemctl is-active nginx")
run(client, "systemctl status nginx --no-pager 2>&1 | head -10", sudo_pass=VPS_PASS)

print("\n--- listening ports ---")
run(client, "ss -tlnp | grep -E ':80|:443'")

print("\n--- DNS resolve ivaloragadget.com ---")
run(client, "dig +short ivaloragadget.com A 2>/dev/null || nslookup ivaloragadget.com 2>&1 | head -8")

print("\n--- curl via domain ---")
run(client, "curl -s -o /dev/null -w '%{http_code}' --connect-timeout 5 http://ivaloragadget.com/ 2>&1 || echo 'curl failed'")

print("\n--- nginx config server_name ---")
run(client, "grep server_name /etc/nginx/sites-available/ivalora")

print("\n--- nginx error log ---")
run(client, "tail -5 /var/log/nginx/error.log 2>/dev/null || echo 'no error log'", sudo_pass=VPS_PASS)

client.close()
