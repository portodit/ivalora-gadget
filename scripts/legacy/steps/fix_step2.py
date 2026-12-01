import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Update .env with correct password
commands = [
    # Update .env file
    ("update_env", f'''cat > /home/ivalora/LESAVI-SURAMADU/.env << 'EOF'
NODE_ENV=development
DATABASE_URL=postgresql://postgres:{os.environ["PROD_DB_PASS"]}@localhost:5432/lesavi_db
PORT=8080
SESSION_SECRET={os.environ["SESSION_SECRET"]}
LOG_LEVEL=info
EOF'''),

    # Verify .env
    ("verify_env", "cat /home/ivalora/LESAVI-SURAMADU/.env"),

    # Install drizzle-kit globally and run migration
    ("install_drizzle", "cd /home/ivalora/LESAVI-SURAMADU && pnpm add -D drizzle-kit 2>&1"),
]

with open('fix_step2.txt', 'w', encoding='utf-8') as f:
    for name, cmd in commands:
        stdin, stdout, stderr = client.exec_command(cmd)
        output = stdout.read().decode('utf-8', errors='replace').strip()
        f.write(f"[{name}]\n{output[:2000]}\n\n")

client.close()
print("Step 2 complete")