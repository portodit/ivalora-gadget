<#
.SYNOPSIS
  Cek status lingkungan lokal: PostgreSQL native, database IVALORA, Docker,
  stack Supabase lokal, edge functions, dan jangkauan project Supabase Cloud.
#>
[CmdletBinding()]
param(
  [string]$DatabaseName = 'ivalora_db',
  [int]$Port = 5432
)

function Resolve-Psql {
  $cmd = Get-Command psql -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $c = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending
  if ($c) { return $c[0].FullName }
  return $null
}

function Test-TcpPort([int]$Port, [int]$TimeoutMs = 1500) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
    if (-not $iar.AsyncWaitHandle.WaitOne($TimeoutMs)) { return $false }
    $client.EndConnect($iar)
    return $true
  } catch { return $false } finally { $client.Close() }
}

Write-Host '=== 1. PostgreSQL native ==='
$pgUp = Test-TcpPort $Port
Write-Host ("  port {0}: {1}" -f $Port, $(if ($pgUp) { 'LISTEN' } else { 'DOWN' }))
if ($pgUp) {
  $psql = Resolve-Psql
  if ($psql) {
    $dbs = & $psql -h 127.0.0.1 -p $Port -U postgres -tAc "SELECT datname FROM pg_database WHERE datistemplate = false" 2>$null
    Write-Host '  database:' (($dbs | ForEach-Object { $_.Trim() }) -join ', ')
    if ($dbs -contains $DatabaseName) {
      $t = (& $psql -h 127.0.0.1 -p $Port -U postgres -d $DatabaseName -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'").Trim()
      Write-Host "  '$DatabaseName': $t tabel public"
    } else {
      Write-Host "  '$DatabaseName': BELUM ADA (jalankan setup-local-db.ps1)"
    }
  }
}

Write-Host ''
Write-Host '=== 2. Docker / WSL2 (prasyarat stack Supabase lokal) ==='
$dockerOk = $false
try { $dockerOk = [bool](docker info --format '{{.ServerVersion}}' 2>$null) } catch {}
Write-Host "  docker engine : $(if ($dockerOk) { 'READY' } else { 'NOT READY' })"
$wslOut = (wsl --status 2>&1 | Out-String) -replace "`0", ''
if ($wslOut -match 'virtualization is not enabled') {
  Write-Host '  WSL2: virtualization BELUM aktif -> docker tidak bisa start'
} elseif ($wslOut -match 'WSL2 is unable to start') {
  Write-Host '  WSL2: gagal start -> cek fitur Windows Virtual Machine Platform'
} else {
  Write-Host "  WSL2: $(($wslOut -split "`n" | Select-Object -First 2) -join ' ')"
}

Write-Host ''
Write-Host '=== 3. Stack Supabase lokal ==='
foreach ($p in 54921, 54922, 54923) {
  Write-Host ("  port {0}: {1}" -f $p, $(if (Test-TcpPort $p) { 'LISTEN' } else { 'DOWN' }))
}

Write-Host ''
Write-Host '=== 4. Edge functions ==='
$fnDir = Join-Path (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSCommandPath))) 'supabase\functions'
$fn = @(Get-ChildItem $fnDir -Directory -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name)
Write-Host "  source di supabase/functions: $($fn.Count) fungsi"
Write-Host '  served lokal: tidak (butuh Docker + supabase functions serve)'

Write-Host ''
Write-Host '=== 5. Supabase Cloud ==='
$envFile = Join-Path (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSCommandPath))) '.env'
if (Test-Path $envFile) {
  $url = (Select-String -Path $envFile -Pattern '^VITE_SUPABASE_URL=(.+)$').Matches.Groups[1].Value.Trim()
  if ($url) {
    $ref = ([uri]$url).Host.Split('.')[0]
    try {
      $ip = [System.Net.Dns]::GetHostAddresses($ref + '.supabase.co') | Select-Object -First 1
      Write-Host "  $ref : RESOLVE ($ip)"
    } catch {
      Write-Host "  $ref : TIDAK RESOLVE (project hilang / ref salah / tidak ada DNS)"
    }
  }
}
$cliOut = (& supabase functions list 2>&1 | Out-String) -replace "`0", ''
if ($cliOut -match 'AccessTokenRequiredError') {
  Write-Host '  supabase CLI: belum login (jalankan: supabase login)'
} else {
  Write-Host "  supabase CLI: $($cliOut.Trim())"
}

exit 0
