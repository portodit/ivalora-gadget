@echo off
chcp 65001 >nul
title IVALORA GADGET — Migration Tool

echo.
echo  =========================================
echo   IVALORA GADGET — Server Migration Tool
echo  =========================================
echo.
echo  Pilih aksi:
echo.
echo  [1] Upload migrate-supabase.sh ke VPS baru dan jalankan
echo  [2] Upload setup-vps-storage.sh ke VPS SEKARANG dan jalankan
echo  [3] Manual deploy (build + upload dist/)
echo  [4] Keluar
echo.
set /p CHOICE="Pilih [1-4]: "

if "%CHOICE%"=="1" goto migrate_supabase
if "%CHOICE%"=="2" goto setup_storage
if "%CHOICE%"=="3" goto manual_deploy
if "%CHOICE%"=="4" goto end

:migrate_supabase
echo.
echo  [Migrasi Supabase Cloud ke Self-hosted]
echo.
set /p VPS_NEW="IP VPS baru: "
set /p VPS_USER_NEW="Username VPS baru (default: ivalora): "
if "%VPS_USER_NEW%"=="" set VPS_USER_NEW=ivalora

echo.
echo  Upload script ke VPS baru...
python -c "
import paramiko, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
import getpass

host = '%VPS_NEW%'
user = '%VPS_USER_NEW%'
password = getpass.getpass('Password VPS baru: ')

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(host, username=user, password=password, timeout=30)
sftp = client.open_sftp()

script_path = r'%~dp0migrate-supabase.sh'
sftp.put(script_path, '/home/' + user + '/migrate-supabase.sh')
stdin, stdout, stderr = client.exec_command('chmod +x ~/migrate-supabase.sh')
stdout.channel.recv_exit_status()

print('Script berhasil diupload ke VPS baru!')
print('Jalankan via SSH:')
print('  ssh ' + user + '@' + host)
print('  ./migrate-supabase.sh')

sftp.close()
client.close()
"
echo.
echo  Selanjutnya:
echo    1. SSH ke VPS baru: ssh %VPS_USER_NEW%@%VPS_NEW%
echo    2. Edit DB password dulu: nano migrate-supabase.sh
echo    3. Jalankan: ./migrate-supabase.sh
pause
goto end

:setup_storage
echo.
echo  [Setup VPS Storage di VPS Sekarang]
echo.
set VPS_HOST=103.183.74.104
set VPS_USER=ivalora

echo  Upload setup-vps-storage.sh ke %VPS_HOST%...
python -c "
import paramiko, sys, io, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

host = '103.183.74.104'
user = 'ivalora'
password = os.environ['VPS_PASS']

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(host, username=user, password=password, timeout=30)
sftp = client.open_sftp()

script_path = r'%~dp0setup-vps-storage.sh'
sftp.put(script_path, '/home/' + user + '/setup-vps-storage.sh')

stdin, stdout, stderr = client.exec_command('chmod +x ~/setup-vps-storage.sh')
stdout.channel.recv_exit_status()

print('Upload berhasil!')
print('Sekarang jalankan via SSH atau tekan Enter untuk jalankan otomatis...')

sftp.close()
client.close()
"

echo.
set /p RUN_NOW="Jalankan sekarang via SSH? [y/n]: "
if /i "%RUN_NOW%"=="y" (
    echo  Menjalankan setup-vps-storage.sh di VPS...
    python -c "
import paramiko, sys, io, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect('103.183.74.104', username='ivalora', password=os.environ['VPS_PASS'], timeout=30)

stdin, stdout, stderr = client.exec_command('bash ~/setup-vps-storage.sh', timeout=300, get_pty=True)
for line in stdout:
    print(line, end='')
client.close()
"
)
pause
goto end

:manual_deploy
echo.
echo  [Manual Deploy — Build + Upload dist/]
python "%~dp0phase2_deploy.py"
pause
goto end

:end
echo.
echo  Selesai.
pause
