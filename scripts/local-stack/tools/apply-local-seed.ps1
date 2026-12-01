# Jalankan patch skema + seed produk lokal lewat psql di dalam container Docker.
# Dipakai kalau CLI `psql` host tidak tersedia.
#
# Pakai: pwsh -File scripts/local-stack/tools/apply-local-seed.ps1

param(
  [string]$Container = 'supabase_db_mreqldvlkkedcgyxcaon'
)

$ErrorActionPreference = 'Continue'
$toolsDir = $PSScriptRoot

foreach ($file in @('patch-local-schema.sql', 'seed-local-products.sql')) {
  $src = Join-Path $toolsDir $file
  $tmp = "/tmp/$file"
  Write-Host "-- applying $file"
  docker cp $src "${Container}:$tmp" | Out-Null
  docker exec $Container psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f $tmp
  if ($LASTEXITCODE -ne 0) { throw "$file gagal" }
}

Write-Host '-- ringkasan'
docker exec $Container psql -U postgres -d postgres -t -A -c "select 'master=' || (select count(*) from master_products) || ' katalog=' || (select count(*) from catalog_products) || ' unit=' || (select count(*) from stock_units) || ' bonus=' || (select count(*) from bonus_items)"
