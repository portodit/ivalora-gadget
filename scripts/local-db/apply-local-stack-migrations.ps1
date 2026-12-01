# Terapkan migrasi ke DB Supabase lokal (container) dengan urutan khusus.
#
# Kenapa urutan khusus: supabase/migrations berisi DUA versi schema penuh
# (20260329121424 = versi lama, 20260403193419 = versi baru/produksi).
# Kalau keduanya applied berurutan, versi lama membuat tabel lebih dulu dan
# versi baru gagal (CREATE TYPE/TABLE "already exists"), sehingga bentuk tabel
# lokal != bentuk DB produksi (lihat src/integrations/supabase/types.ts).
# Strategi: versi produksi (#20260403193419) diterapkan lebih dulu, sisanya
# menyusul. Semua statement yang bentrok dilog, bukan dihentikan.
#
# Pakai: pwsh -File scripts/local-db/apply-local-stack-migrations.ps1

param(
  [string]$DbHost = '127.0.0.1',
  [int]$DbPort = 54922,
  [string]$DbUser = 'postgres',
  [string]$DbName = 'postgres',
  [string]$Password = 'postgres'
)

# PowerShell 5.1 mengubah stderr dari exe native jadi ErrorRecord; dengan
# ErrorActionPreference=Stop itu också jadi fatal. Jadi jangan pakai Stop.
$ErrorActionPreference = 'Continue'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$migrationsDir = Join-Path $projectRoot 'supabase\migrations'
$seedFile = Join-Path $projectRoot 'supabase\seed.sql'
$logDir = Join-Path $projectRoot 'scripts\local-stack\logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logPath = Join-Path $logDir 'local-stack-migrations.log'

$psql = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psql) {
  $psql = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1
  if (-not $psql) { throw 'psql.exe tidak ditemukan' }
  $psql = $psql.FullName
}

$env:PGPASSWORD = $Password

function Invoke-Sql {
  param([string]$Sql, [string]$Label = 'sql')
  $out = & $psql -w -h $DbHost -p $DbPort -U $DbUser -d $DbName -v ON_ERROR_STOP=0 -q -c $Sql 2>&1 | Out-String
  if ($out -match 'ERROR') {
    Add-Content -Path $logPath -Value "### $Label`n$out"
    Write-Host "  ! error pada $Label (lihat log)" -ForegroundColor Yellow
  }
  return $out
}

if (Test-Path $logPath) { Remove-Item $logPath -Force }
"=== apply $(Get-Date -Format s) ===" | Set-Content $logPath

Write-Host 'Membersihkan schema public...'
Invoke-Sql -Sql 'DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO postgres; GRANT ALL ON SCHEMA public TO anon; GRANT ALL ON SCHEMA public TO authenticated; GRANT ALL ON SCHEMA public TO service_role;' -Label 'reset-public' | Out-Null

$files = Get-ChildItem $migrationsDir -Filter '*.sql' | Sort-Object Name
$priority = '20260403193419_3157577e-f1e6-4029-83b4-f0e82075af63.sql'
$ordered = @($files | Where-Object Name -eq $priority) + @($files | Where-Object Name -ne $priority)

foreach ($f in $ordered) {
  Write-Host "  applying $($f.Name)"
  $out = & $psql -w -h $DbHost -p $DbPort -U $DbUser -d $DbName -v ON_ERROR_STOP=0 -q -f $f.FullName 2>&1 | Out-String
  Add-Content -Path $logPath -Value "### $($f.Name)`n$out"
}

Write-Host 'Menerapkan seed...'
$out = & $psql -w -h $DbHost -p $DbPort -U $DbUser -d $DbName -v ON_ERROR_STOP=0 -q -f $seedFile 2>&1 | Out-String
Add-Content -Path $logPath -Value "### seed.sql`n$out"

# Postgres biasa tidak memberi privilege default seperti Supabase cloud, jadi
# grant untuk anon/authenticated/service_role harus diberi eksplisit.
Write-Host 'Memberikan grant Supabase (anon/authenticated/service_role)...'
$grants = @'
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
'@
$out = & $psql -w -h $DbHost -p $DbPort -U $DbUser -d $DbName -v ON_ERROR_STOP=0 -q -c $grants 2>&1 | Out-String
Add-Content -Path $logPath -Value "### grants`n$out"

$errCount = (Select-String -Path $logPath -Pattern 'ERROR' -AllMatches | Measure-Object).Count
Write-Host "Selesai. Baris log: $logPath"
Write-Host "Total ERROR tercatat: $errCount"
