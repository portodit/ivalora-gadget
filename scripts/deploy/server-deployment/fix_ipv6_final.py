import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
def run(client, cmd, sudo_pass=None):
    full = f"echo '{sudo_pass}' | sudo -S bash -c \"{cmd}\" 2>&1" if sudo_pass else cmd
    _, stdout, stderr = client.exec_command(full, timeout=15)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    rc  = stdout.channel.recv_exit_status()
    return out, rc

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
try:
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=15)
    print("Searching for IPv6 listen lines...")
    
    # Using grep to find files and sed to comment them in one go if possible
    # We'll first list them to be sure
    find_cmd = "grep -rl 'listen \\[::\\]' /etc/nginx/"
    files_to_fix, rc = run(client, find_cmd)
    
    if not files_to_fix:
        print("No files with IPv6 listen found.")
    else:
        for file_path in files_to_fix.splitlines():
            print(f"Fixing {file_path}...")
            # Comment out any line that has 'listen [::]'
            # We use a very specific sed pattern to avoid breaking other things
            fix_cmd = f"sed -i '/listen \\[::\\]/s/^/# /' {file_path}"
            run(client, fix_cmd, sudo_pass=VPS_PASS)

    print("Testing Nginx configuration...")
    test_out, test_rc = run(client, "nginx -t", sudo_pass=VPS_PASS)
    print(f"[{test_rc}] {test_out}")
    
    if test_rc == 0:
        print("Reloading Nginx...")
        run(client, "systemctl reload nginx", sudo_pass=VPS_PASS)
        print("SUCCESS: IPv6 listen lines commented out and Nginx reloaded.")
    else:
        print("ERROR: Nginx test failed. Please check manually.")

finally:
    client.close()
