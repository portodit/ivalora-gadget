import os
import paramiko
import subprocess
import bcrypt

# Generate a proper bcrypt hash untuk password dari ADMIN_PASSWORD
password = os.environ["ADMIN_PASSWORD"]
salt = bcrypt.gensalt()
hash = bcrypt.hashpw(password.encode(), salt).decode()
print(f"Generated hash: {hash}")

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

# Create tables with proper password hash
sql = f'''
-- Create account_managers table
CREATE TABLE IF NOT EXISTS account_managers (
    id SERIAL PRIMARY KEY,
    nik TEXT UNIQUE NOT NULL,
    nama TEXT,
    slug TEXT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT DEFAULT 'admin',
    tipe TEXT,
    divisi TEXT,
    segmen TEXT,
    witel TEXT,
    jabatan TEXT,
    aktif BOOLEAN DEFAULT true,
    cross_witel BOOLEAN DEFAULT false,
    telegram_chat_id TEXT,
    telegram_code TEXT,
    telegram_code_expiry TIMESTAMP,
    kpi_activity INTEGER DEFAULT 0,
    discovered_from TEXT,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Create app_settings table
CREATE TABLE IF NOT EXISTS app_settings (
    id SERIAL PRIMARY KEY,
    telegram_bot_token TEXT,
    sharepoint_performance_url TEXT,
    sharepoint_funnel_url TEXT,
    sharepoint_activity_url TEXT,
    auto_send_on_import BOOLEAN DEFAULT false,
    kpi_activity_default INTEGER DEFAULT 0,
    g_sheets_spreadsheet_id TEXT,
    g_sheets_funnel_spreadsheet_id TEXT,
    g_sheets_api_key TEXT,
    g_sheets_funnel_pattern TEXT,
    g_sheets_sync_enabled BOOLEAN DEFAULT false,
    g_sheets_sync_hour_wib INTEGER DEFAULT 8,
    g_sheets_sync_interval_days INTEGER DEFAULT 1,
    g_sheets_last_sync_at TIMESTAMP,
    g_sheets_last_sync_result TEXT,
    g_drive_folder_performance TEXT,
    g_drive_folder_funnel TEXT,
    g_drive_folder_activity TEXT,
    g_drive_folder_target TEXT,
    g_drive_sync_enabled BOOLEAN DEFAULT false,
    g_drive_sync_hour_wib INTEGER DEFAULT 8,
    g_drive_sync_interval_days INTEGER DEFAULT 1,
    g_drive_last_check_at TIMESTAMP,
    non_aktif_ams_cleaned TEXT,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Create sales_funnel table
CREATE TABLE IF NOT EXISTS sales_funnel (
    id SERIAL PRIMARY KEY,
    lopid TEXT NOT NULL,
    judul_proyek TEXT NOT NULL,
    pelanggan TEXT NOT NULL,
    nilai_proyek REAL DEFAULT 0,
    est_rev REAL,
    divisi TEXT NOT NULL,
    segmen TEXT,
    witel TEXT,
    status_f TEXT,
    proses TEXT,
    status_proyek TEXT,
    kategori_kontrak TEXT,
    project_type TEXT,
    is_report TEXT,
    estimate_bulan TEXT,
    month_subs INTEGER,
    nama_am TEXT,
    nik_am TEXT,
    report_date TEXT,
    created_date TEXT,
    snapshot_date TEXT,
    tahun_anggaran INTEGER,
    import_id INTEGER,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Create sales_activity table
CREATE TABLE IF NOT EXISTS sales_activity (
    id SERIAL PRIMARY KEY,
    nik TEXT NOT NULL,
    fullname TEXT,
    divisi TEXT,
    segmen TEXT,
    regional TEXT,
    witel TEXT,
    nipnas TEXT,
    ca_name TEXT,
    activity_type TEXT,
    label TEXT,
    lopid TEXT,
    createdat_activity TEXT,
    activity_start_date TEXT,
    activity_end_date TEXT,
    pic_name TEXT,
    pic_jobtitle TEXT,
    pic_role TEXT,
    pic_phone TEXT,
    activity_notes TEXT,
    snapshot_date TEXT,
    import_id INTEGER,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(nik, createdat_activity)
);

-- Create sessions table
CREATE TABLE IF NOT EXISTS sessions (
    sid TEXT PRIMARY KEY,
    sess TEXT NOT NULL,
    expired TIMESTAMP NOT NULL
);

-- Create index for sessions
CREATE INDEX IF NOT EXISTS IDX_session_expired ON sessions (expired);
'''

# Escape single quotes in hash for psql
escaped_hash = hash.replace("'", "''")

# Insert admin with proper hash
insert_sql = f"""
DELETE FROM account_managers WHERE nik = '160203';
INSERT INTO account_managers (nik, nama, email, password_hash, role, aktif)
VALUES ('160203', 'Admin Lesavi', 'admin@lesavi.com', '{escaped_hash}', 'super_admin', true);
"""

commands = [
    ("create_tables", f'sudo -u postgres psql -d lesavi_db -c "{sql}"'),
    ("insert_admin", f'sudo -u postgres psql -d lesavi_db -c "{insert_sql}"'),
]

with open('fix_step3.txt', 'w', encoding='utf-8') as f:
    for name, cmd in commands:
        stdin, stdout, stderr = client.exec_command(cmd)
        output = stdout.read().decode('utf-8', errors='replace').strip()
        err = stderr.read().decode('utf-8', errors='replace').strip()
        f.write(f"[{name}]\nOUT: {output[:2000]}\nERR: {err[:500]}\n\n")

client.close()
print("Step 3 complete - Tables and admin created")