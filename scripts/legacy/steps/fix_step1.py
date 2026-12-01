import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

commands = [
    # Stop backend
    ("stop", "pkill -f 'node.*apps/api' 2>/dev/null; sleep 1"),

    # Reset postgres password to a known value
    ("reset_pg_pass", f'''sudo -u postgres psql -c "ALTER USER postgres WITH PASSWORD '{os.environ["PROD_DB_PASS"]}';" 2>&1'''),

    # Check if database exists
    ("check_db", "sudo -u postgres psql -lqt 2>&1 | cut -d \| -f 1 | grep -w lesavi_db"),

    # Create database if not exists
    ("create_db", "sudo -u postgres psql -c \"CREATE DATABASE lesavi_db;\" 2>&1 || echo 'DB exists'"),

    # Create extension for UUID
    ("create_ext", "sudo -u postgres psql -d lesavi_db -c 'CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\";' 2>&1"),

    # Run migrations
    ("migrate", "cd /home/ivalora/LESAVI-SURAMADU && pnpm drizzle-kit push 2>&1 || echo 'Migration attempted'"),
]

with open('fix_all.txt', 'w', encoding='utf-8') as f:
    for name, cmd in commands:
        stdin, stdout, stderr = client.exec_command(cmd)
        output = stdout.read().decode('utf-8', errors='replace').strip()
        err = stderr.read().decode('utf-8', errors='replace').strip()
        f.write(f"[{name}]\nOUT: {output}\nERR: {err}\n\n")

client.close()
print("Step 1 complete - Database fix attempted")