# Menyalakan stack lokal IVALORA (Supabase di Docker + Vite dev server).
#
# Pakai: powershell -File scripts/local-stack/start-local.ps1
param(
  [switch]$SkipMigrations,
  [switch]$SkipVite
)

$ErrorActionPreference = 'Continue'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$workdir = Join-Path $projectRoot 'scripts\local-supabase'
$logDir = Join-Path $projectRoot 'scripts\local-stack\logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

Write-Host '== 1/4 Docker =='
$dockerReady = (docker info --format '{{.ServerVersion}}' 2>$null | Out-String).Trim()
if (-not $dockerReady) {
  Write-Host '  Docker belum jalan, menyalakan Docker Desktop...'
  Start-Process 'C:\Program Files\Docker\Docker\Docker Desktop.exe' | Out-Null
  $deadline = (Get-Date).AddMinutes(3)
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 5
    $dockerReady = (docker info --format '{{.ServerVersion}}' 2>$null | Out-String).Trim()
    if ($dockerReady) { break }
  }
}
if (-not $dockerReady) { throw 'Docker tidak siap dalam 3 menit' }
Write-Host "  Docker engine $dockerReady"

Write-Host '== 2/4 Supabase stack (Postgres/PostgREST/GoTrue/Storage/Edge Functions/Kong) =='
& supabase start --workdir $workdir -x realtime,vector,supavisor,logflare,imgproxy,postgres-meta 2>&1 | Out-String |
  ForEach-Object {
    $json = $_
    foreach ($field in 'API_URL', 'STUDIO_URL', 'DB_URL') {
      if ($json -match """$field"":\s*""([^""]+)""") { Write-Host "  $field = $($Matches[1])" }
    }
    if ($json -match '"_tag":"Error"') { Write-Warning "supabase start reported an error, see output above" }
  }

Write-Host '== 3/4 Migrasi + seed =='
# Postgres container butuh beberapa detik setelah start; query sebelum siap
# gagal dengan "the database system is starting up".
Write-Host '  menunggu Postgres siap...'
$env:PGPASSWORD = 'postgres'
$psql = (Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' | Sort-Object FullName -Descending | Select-Object -First 1).FullName
$dbReady = $false
for ($i = 0; $i -lt 60; $i++) {
  & $psql -w -t -A -h 127.0.0.1 -p 54922 -U postgres -d postgres -c 'select 1;' 2>$null | Out-Null
  if ($LASTEXITCODE -eq 0) { $dbReady = $true; break }
  Start-Sleep -Seconds 3
}
if (-not $dbReady) { throw 'Postgres tidak siap dalam 3 menit' }
Write-Host '  Postgres siap'

if ($SkipMigrations) {
  Write-Host '  dilewati (--SkipMigrations)'
} else {
  $env:PGPASSWORD = 'postgres'
  $hasSchema = (& $psql -w -t -A -h 127.0.0.1 -p 54922 -U postgres -d postgres -c "select count(*) from information_schema.tables where table_schema='public';" 2>$null | Out-String).Trim()
  if ($hasSchema -eq '0') {
    & (Join-Path $projectRoot 'scripts\local-db\apply-local-stack-migrations.ps1')
    & (Join-Path $PSScriptRoot 'tools\seed-local-admin.ps1')
  } else {
    Write-Host "  schema sudah ada ($hasSchema tabel), migrasi dilewati"
    Write-Host '  jalankan scripts/local-db/apply-local-stack-migrations.ps1 + tools/seed-local-admin.ps1 untuk reset'
  }
}

# Seed produk selalu dijalankan: idempoten (id dari md5 kunci), dan
# supabase/seed.sql memang tidak berisi produk.
Write-Host '  seed produk lokal (master/katalog/stok unit)...'
& (Join-Path $PSScriptRoot 'tools\seed-local-products.ps1')

Write-Host '== 4/4 .env.local + Vite =='
& (Join-Path $PSScriptRoot 'tools\write-local-env.ps1')

if (-not $SkipVite) {
  $listening = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
  if ($listening) {
    Write-Host '  Vite sudah jalan di http://localhost:5173'
  } else {
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "cd /d `"$projectRoot`" && npm run dev > `"$logDir\vite-dev.log`" 2>&1" -WindowStyle Hidden
    Start-Sleep -Seconds 6
    Write-Host "  Vite start (log: $logDir\vite-dev.log)"
  }
}

Write-Host ''
Write-Host 'Selesai:'
Write-Host '  App        : http://localhost:5173/'
Write-Host '  Admin login: http://localhost:5173/admin/login  (bliaditdev@gmail.com / admin123)'
Write-Host '  Supabase   : http://127.0.0.1:54921  |  DB: 127.0.0.1:54922 (postgres/postgres)'
Write-Host '  Studio     : http://127.0.0.1:54923'
