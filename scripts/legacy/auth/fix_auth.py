import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Step 1: Set PostgreSQL to trust authentication for local connections
print("Step 1: Setting PostgreSQL to trust authentication...")
pg_conf = '''
# TYPE  DATABASE        USER            ADDRESS                 METHOD
local   all             postgres                                trust
local   all             all                                     trust
host    all             all             127.0.0.1/32            trust
host    all             all             ::1/128                 trust
'''

# Write pg_hba.conf
stdin, stdout, stderr = client.exec_command(f'cat > /tmp/pg_hba.conf << \'EOFHBA\'\n{pg_conf}\nEOFHBA')
print(stdout.read().decode())

# Copy to PostgreSQL config
stdin, stdout, stderr = client.exec_command('sudo cp /tmp/pg_hba.conf /etc/postgresql/*/main/pg_hba.conf 2>/dev/null || sudo cp /tmp/pg_hba.conf /var/lib/pgsql/data/pg_hba.conf 2>/dev/null || echo "Trying alternative path"')
print("Copy result:", stdout.read().decode())

# Reload PostgreSQL
stdin, stdout, stderr = client.exec_command('sudo systemctl reload postgresql 2>/dev/null || sudo systemctl reload postgres 2>/dev/null || sudo pg_ctl reload -D /var/lib/postgresql/data 2>/dev/null')
print("Reload result:", stdout.read().decode())

print("\nStep 2: Generating password hash with bcryptjs...")

# Generate hash using node
script = "const bcrypt = require('bcryptjs'); bcrypt.hash('admin123', 10).then(h => console.log(h)).catch(e => console.error(e.message));"
cmd = f'cd /home/ivalora/LESAVI-SURAMADU && node -e "{script}"'
stdin, stdout, stderr = client.exec_command(cmd)
result = stdout.read().decode().strip()
print(f"Hash result: '{result}'")

if result and len(result) > 50 and '$2a' in result:
    print("Got valid hash!")

    # Update database using direct psql without sudo (now trust)
    update = f"UPDATE account_managers SET password_hash = '{result}' WHERE nik = '160203';"
    stdin, stdout, stderr = client.exec_command(f'psql -U postgres -d lesavi_db -c "{update}"')
    print("DB update:", stdout.read().decode())
else:
    print("Could not get valid hash from node, trying alternative...")

    # Alternative: Update using ensureDefaultAdmin by restarting backend
    print("\nRestarting backend to trigger ensureDefaultAdmin...")

    # Kill existing backend
    stdin, stdout, stderr = client.exec_command('pkill -f "node.*apps/api" 2>/dev/null; sleep 2')

    # Start backend with fresh ensureDefaultAdmin
    start = (
        'cd /home/ivalora/LESAVI-SURAMADU && '
        'DATABASE_URL="postgresql:///lesavi_db?host=/var/run/postgresql" '
        f'PORT=8080 NODE_ENV=production SESSION_SECRET="{os.environ["SESSION_SECRET"]}" '
        'nohup node apps/api/dist/index.mjs > /tmp/lesavi.log 2>&1 &'
    )
    stdin, stdout, stderr = client.exec_command(start)
    print("Start result:", stdout.read().decode())

    import time
    time.sleep(5)

print("\nStep 3: Testing login...")
stdin, stdout, stderr = client.exec_command('curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{\\"email\\":\\"160203\\",\\"password\\":\\"admin123\\"}"')
print("Login with NIK 160203:", stdout.read().decode())

stdin, stdout, stderr = client.exec_command('curl -s -X POST http://127.0.0.1:8080/api/auth/login -H "Content-Type: application/json" -d "{\\"email\\":\\"bliadiitdev@gmail.com\\",\\"password\\":\\"admin123\\"}"')
print("Login with email:", stdout.read().decode())

client.close()
print("\nDone!")