<#
.SYNOPSIS
  Creates the local IVALORA database in native PostgreSQL then applies
  all supabase/migrations/*.sql plus supabase/seed.sql.

.DESCRIPTION
  No Docker required. Used when the Supabase local stack cannot run
  (WSL2 / virtualization disabled).

  Note: this only provisions the SQL database. Supabase Auth, Storage and
  Edge Functions still require the full Supabase stack (Docker).

.EXAMPLE
  .\scripts\local-db\setup-local-db.ps1
  .\scripts\local-db\setup-local-db.ps1 -DatabaseName ivalora_db -Port 5432
#>
[CmdletBinding()]
param(
  [string]$DatabaseName = 'ivalora_db',
  [int]$Port = 5432,
  [string]$Host_ = '127.0.0.1',
  [string]$User = 'postgres',
  [switch]$SkipSeed
)

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $PSCommandPath
$projectRoot = Split-Path -Parent (Split-Path -Parent $scriptDir)
$migrationsDir = Join-Path $projectRoot 'supabase\migrations'
$seedFile = Join-Path $projectRoot 'supabase\seed.sql'
$bootstrapFile = Join-Path $scriptDir 'bootstrap.sql'
$logDir = Join-Path $scriptDir 'logs'

function Resolve-Psql {
  $cmd = Get-Command psql -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $c = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending
  if ($c) { return $c[0].FullName }
  throw 'psql.exe not found. Install PostgreSQL 16 or add it to PATH.'
}

# psql writes NOTICEs to stderr; PowerShell turns those into terminating errors
# when ErrorActionPreference is Stop, so run them with a local preference.
# Returns the exit code; stdout/stderr text lands in $script:PsqlOutput.
function Invoke-Psql {
  param([string[]]$Arguments, [string]$LogPath)
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    if ($LogPath) {
      & $psql @Arguments *> $LogPath
    } else {
      $script:PsqlOutput = (& $psql @Arguments 2>&1 | Out-String)
    }
    $code = $LASTEXITCODE
    if ($LogPath -and (Test-Path $LogPath)) {
      $script:PsqlOutput = (Get-Content $LogPath -Raw)
    }
    return $code
  } finally {
    $ErrorActionPreference = $prev
  }
}

$psql = Resolve-Psql
Write-Host "psql: $psql"

$common = @('-h', $Host_, '-p', $Port, '-U', $User, '-v', 'ON_ERROR_STOP=0', '-q')
$dbArgs = @('-h', $Host_, '-p', $Port, '-U', $User, '-d', $DatabaseName, '-v', 'ON_ERROR_STOP=0', '-q')

$probe = Invoke-Psql @($common + @('-tAc', "SELECT 1"))
if ($probe -ne 0) { throw "Cannot connect to PostgreSQL on $Host_`:$Port" }

Invoke-Psql @($common + @('-tAc', "SELECT count(*) FROM pg_database WHERE datname = '$DatabaseName'")) | Out-Null
$exists = ($script:PsqlOutput).Trim()
if ($exists -eq '1') {
  Write-Host "Database '$DatabaseName' already exists, reusing it."
} else {
  Write-Host "Creating database '$DatabaseName'..."
  if ((Invoke-Psql @($common + @('-c', "CREATE DATABASE $DatabaseName ENCODING 'UTF8'"))) -ne 0) {
    throw 'Failed to create database.'
  }
}

Write-Host 'Applying bootstrap (roles + auth/storage schema)...'
if ((Invoke-Psql @($dbArgs + @('-f', $bootstrapFile))) -ne 0) { throw 'Failed to apply bootstrap.sql' }

if (-not (Test-Path $migrationsDir)) { throw "Migrations folder not found: $migrationsDir" }
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$files = Get-ChildItem $migrationsDir -Filter '*.sql' | Sort-Object Name
Write-Host "Applying $($files.Count) migration files..."
$failed = @()

foreach ($f in $files) {
  $log = Join-Path $logDir ($f.BaseName + '.log')
  $code = Invoke-Psql @($dbArgs + @('-f', $f.FullName)) $log
  if ($code -ne 0) {
    $err = (Select-String -Path $log -Pattern 'ERROR:' -SimpleMatch | Select-Object -First 1).Line
    $failed += [pscustomobject]@{ File = $f.Name; Error = $err }
    Write-Host "  [FAIL] $($f.Name)" -ForegroundColor Yellow
  } else {
    Write-Host "  [OK]   $($f.Name)"
  }
}

if (-not $SkipSeed -and (Test-Path $seedFile)) {
  Write-Host 'Applying seed.sql...'
  $seedLog = Join-Path $logDir 'seed.log'
  if ((Invoke-Psql @($dbArgs + @('-f', $seedFile)) $seedLog) -ne 0) {
    Write-Host '  [WARN] seed.sql reported errors, see logs\seed.log' -ForegroundColor Yellow
  } else {
    Write-Host '  [OK]   seed.sql'
  }
}

Invoke-Psql @($dbArgs + @('-tAc', "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")) | Out-Null
$tableCount = ($script:PsqlOutput).Trim()

Write-Host ''
Write-Host '=== Done ==='
Write-Host "Database      : $DatabaseName (port $Port)"
Write-Host "Public tables : $tableCount"
Write-Host "Failed files  : $($failed.Count)"
if ($failed.Count) {
  $failed | Format-Table -AutoSize | Out-String | Write-Host
  Write-Host "Per-file logs: $logDir"
}
Write-Host ''
Write-Host ("Manual connect:  psql -h 127.0.0.1 -U postgres -d {0}" -f $DatabaseName)
