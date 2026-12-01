import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
CONF_PATH = "/etc/nginx/sites-available/ivalora"

def run(client, cmd, sudo_pass=None):
    full = f"echo '{sudo_pass}' | sudo -S bash -c \"{cmd}\" 2>&1" if sudo_pass else cmd
    _, stdout, _ = client.exec_command(full, timeout=15)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    rc  = stdout.channel.recv_exit_status()
    print(f"[{rc}] {out[:300]}")
    return out, rc

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
try:
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=15)
    print("Connected to VPS...")

    print(f"Reading {CONF_PATH}...")
    content, rc = run(client, f"cat {CONF_PATH}")
    
    if rc != 0:
        print("Failed to read config file.")
        exit(1)

    print("Fixing IPv6 listen lines...")
    # Comment out IPv6 listen lines
    lines = content.splitlines()
    new_lines = []
    changes = 0
    for line in lines:
        if "listen [::]:" in line and not line.strip().startswith("#"):
            new_lines.append("    # " + line.strip())
            changes += 1
        else:
            new_lines.append(line)
    
    if changes == 0:
        print("No IPv6 listen lines found or already fixed.")
    else:
        new_content = "\n".join(new_lines)
        # Write back using a temporary file to avoid permission issues with redirection
        temp_file = "/tmp/ivalora_nginx_fixed"
        client.exec_command(f"echo '{new_content}' > {temp_file}")
        print(f"Updating {CONF_PATH}...")
        run(client, f"cp {temp_file} {CONF_PATH}", sudo_pass=VPS_PASS)
        
        print("Testing Nginx configuration...")
        test_out, test_rc = run(client, "nginx -t", sudo_pass=VPS_PASS)
        
        if test_rc == 0:
            print("Reloading Nginx...")
            run(client, "systemctl reload nginx", sudo_pass=VPS_PASS)
            print("IPv6 issue fixed and Nginx reloaded successfully!")
        else:
            print("Nginx config test failed! Reverting changes...")
            # Revert if test fails
            client.exec_command(f"echo '{content}' > {temp_file}")
            run(client, f"cp {temp_file} {CONF_PATH}", sudo_pass=VPS_PASS)

finally:
    client.close()
