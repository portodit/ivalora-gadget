# Terapkan seed produk lokal (master/katalog/stok unit) ke DB Supabase lokal.
#
# Seed resmi (supabase/seed.sql) tidak berisi produk, jadi halaman
# Master Produk & Katalog kosong di stack lokal. File ini mengisinya
# dan aman dijalankan berulang (id dihitung dari md5 kunci).
#
# Pakai: pwsh -File scripts/local-stack/tools/seed-local-products.ps1

param(
  [string]$DbHost = '127.0.0.1',
  [int]$DbPort = 54922,
  [string]$DbUser = 'postgres',
  [string]$DbName = 'postgres',
  [string]$Password = 'postgres'
)

$ErrorActionPreference = 'Continue'
$projectRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$sqlFile = Join-Path $PSScriptRoot 'seed-local-products.sql'

if (-not (Test-Path $sqlFile)) { throw "File seed tidak ditemukan: $sqlFile" }

$psql = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psql) {
  $psql = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1
  if (-not $psql) { throw 'psql.exe tidak ditemukan' }
  $psql = $psql.FullName
}

$env:PGPASSWORD = $Password

$out = & $psql -w -h $DbHost -p $DbPort -U $DbUser -d $DbName -v ON_ERROR_STOP=1 -q -f $sqlFile 2>&1 | Out-String
Write-Host $out
# 'ERROR' dicek case-sensitive: stderr psql diwrapping PowerShell jadi ErrorRecord
# dan teks 'NativeCommandError' mengandung kata 'Error' sehingga '-match'
# (case-insensitive) salah menandai seed NOTICE sebagai kegagalan.
if ($LASTEXITCODE -ne 0 -or $out -cmatch 'ERROR') { throw 'Seed produk lokal gagal (lihat output di atas)' }

$check = & $psql -w -h $DbHost -p $DbPort -U $DbUser -d $DbName -t -A -c @"
select 'master=' || (select count(*) from master_products)
     || ' katalog=' || (select count(*) from catalog_products)
     || ' unit=' || (select count(*) from stock_units);
"@ 2>&1 | Out-String
Write-Host "Selesai: $check"
