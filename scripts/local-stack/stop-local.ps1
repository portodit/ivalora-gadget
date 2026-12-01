# Mematikan stack lokal (Vite + Supabase/Docker). Data Postgres tetap ada di volume Docker.
param([switch]$KeepContainers)

$ErrorActionPreference = 'Continue'
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$workdir = Join-Path $projectRoot 'scripts\local-supabase'

$listeners = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
foreach ($c in $listeners) {
  Write-Host "  stop proses vite (pid $($c.OwningProcess))"
  Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
}

if ($KeepContainers) {
  Write-Host '  container Supabase dibiarkan jalan'
} else {
  & supabase stop --workdir $workdir --no-backup 2>&1 | Select-Object -Last 5 | ForEach-Object { "  $_" }
  Write-Host '  stack Supabase dihentikan (volume data tetap ada)'
}
