<#
.SYNOPSIS
  Drop lalu buat ulang database IVALORA lokal, bersih dari nol.
.DESCRIPTION
  Menghapus seluruh data di database lokal (bukan data produksi).
  Setelah ini jalankan setup-local-db.ps1 untuk menerapkan migrasi + seed.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
  [string]$DatabaseName = 'ivalora_db',
  [int]$Port = 5432,
  [string]$Host_ = '127.0.0.1',
  [string]$User = 'postgres'
)

$ErrorActionPreference = 'Stop'

function Resolve-Psql {
  $cmd = Get-Command psql -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $c = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending
  if ($c) { return $c[0].FullName }
  throw 'psql.exe tidak ditemukan.'
}

$psql = Resolve-Psql
$common = @('-h', $Host_, '-p', $Port, '-U', $User, '-v', 'ON_ERROR_STOP=1', '-q')

$exists = (& $psql @common -tAc "SELECT count(*) FROM pg_database WHERE datname = '$DatabaseName'" | Out-String).Trim()
if ($exists -ne '1') {
  Write-Host "Database '$DatabaseName' tidak ada, tidak ada yang di-drop."
  exit 0
}

if ($PSCmdlet.ShouldProcess("database '$DatabaseName'", 'DROP + CREATE')) {
  Write-Host "Menghentikan koneksi aktif ke '$DatabaseName'..."
  & $psql @common -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DatabaseName' AND pid <> pg_backend_pid()" | Out-Null
  Write-Host "Drop database '$DatabaseName'..."
  & $psql @common -c "DROP DATABASE $DatabaseName" | Out-Null
  Write-Host "Membuat ulang '$DatabaseName'..."
  & $psql @common -c "CREATE DATABASE $DatabaseName ENCODING 'UTF8'" | Out-Null
  Write-Host 'Selesai. Jalankan setup-local-db.ps1 untuk reinstate schema + data awal.'
}
