import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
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
    print("Searching for IPv6 listen lines in /etc/nginx/...")
    
    # Find files containing listen [::]
    find_cmd = "grep -r 'listen \\[::\\]' /etc/nginx/"
    out, rc = run(client, find_cmd)
    
    if not out:
        print("No IPv6 listen lines found in /etc/nginx/.")
        exit(0)

    print("\nFiles found:")
    print(out)
    
    # Process each file found
    for line in out.splitlines():
        if ":" in line:
            file_path = line.split(":")[0]
            print(f"\nProcessing {file_path}...")
            
            # Use sed to comment out the lines
            sed_cmd = f"sed -i 's/listen \\[\\[::\\]\\]/# listen [::]/g' {file_path}"
            # Actually, standard IPv6 listen is listen [::]:80;
            sed_cmd = f"sed -i 's/listen \\[\\[::\\]\\]/# listen [::]/g' {file_path}" # Fix regex for sed
            # Let's use a simpler sed to comment lines containing [::]
            sed_cmd = f"sed -i '/listen \\[\\[::\\]\\]/s/^/    # /' {file_path}"
            # Wait, regex for [::] in sed is tricky. Let's use a more robust approach.
            
            # Simple approach: comment out any line containing 'listen [::]'
            run(client, f"sed -i '/listen \\[\\[::\\]\\]/s/^/# /' {file_path}", sudo_pass=VPS_PASS)

    print("\nTesting Nginx configuration...")
    test_out, test_rc = run(client, "nginx -t", sudo_pass=VPS_PASS)
    
    if test_rc == 0:
        print("Reloading Nginx...")
        run(client, "systemctl reload nginx", sudo_pass=VPS_PASS)
        print("Done!")
    else:
        print("Nginx test failed. Manual intervention may be needed.")

finally:
    client.close()
