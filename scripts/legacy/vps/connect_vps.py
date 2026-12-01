import os
import paramiko
import sys

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    print(f"Connecting to {VPS_HOST}...")
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

    print("Connected successfully!")
    print(f"Logged in as: {VPS_USER}@{VPS_HOST}")
    print("-" * 50)

    # Run some basic commands to verify connection
    commands = [
        "whoami",
        "pwd",
        "uname -a",
        "df -h",
        "free -m"
    ]

    for cmd in commands:
        print(f"\n$ {cmd}")
        stdin, stdout, stderr = client.exec_command(cmd)
        print(stdout.read().decode("utf-8").strip())

    # Check .env file
    print("\n" + "=" * 50)
    print("Checking .env file on VPS...")
    print("=" * 50)
    stdin, stdout, stderr = client.exec_command("cat /home/ivalora/upload-service/.env 2>/dev/null || cat /home/ivalora/.env 2>/dev/null || echo 'File not found'")
    print(stdout.read().decode("utf-8"))

    # Check running services
    print("\n" + "=" * 50)
    print("Checking running services...")
    print("=" * 50)
    stdin, stdout, stderr = client.exec_command("ps aux | grep -E 'node|python|nginx' | grep -v grep")
    print(stdout.read().decode("utf-8"))

    client.close()
    print("\nConnection closed.")

except Exception as e:
    print(f"Error: {e}")
    sys.exit(1)