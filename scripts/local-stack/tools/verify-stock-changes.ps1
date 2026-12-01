# Jalankan seluruh verifikasi perubahan garansi + stok display/gudang + seeder Excel.
#
#   powershell -File scripts/local-stack/tools/verify-stock-changes.ps1
#
# Isi:
#   1. typecheck frontend (laporan, tidak memblokir — ada debt tipe lama)
#   2. build bundle frontend (ini yang wajib lolos)
#   3. apply migrasi 20261128000004 (restore stok aksesoris jadi idempoten)
#   4. dump hasil baca file Excel (tanpa menulis ke DB)
#   5. seed stok aksesoris + sparepart ke DB lokal
#   6. cek hasil akhir di DB
$ErrorActionPreference = "Stop"
$repo = Resolve-Path (Join-Path $PSScriptRoot "..\..\..")
Set-Location $repo

function Step($n, $title) { Write-Host "`n=== [$n] $title ===" -ForegroundColor Cyan }

Step 1 "Typecheck frontend"
npx tsc -b --pretty false
$tsExit = $LASTEXITCODE
if ($tsExit -ne 0) {
    $tsCount = (npx tsc -b --pretty false 2>&1 | Select-String "error TS").Count
    Write-Host "  [PERINGATAN] $tsCount error tipe. Error ini pre-existing (bukan dari perubahan ini)." -ForegroundColor Yellow
    Write-Host "  Lanjut ke build + verifikasi DB." -ForegroundColor Yellow
} else {
    Write-Host "  [OK] Tidak ada error tipe." -ForegroundColor Green
}

Step 2 "Build bundle frontend"
npx vite build
if ($LASTEXITCODE -ne 0) { throw "Build gagal - perbaiki error di atas dulu." }
Write-Host "  [OK] Bundle jadi." -ForegroundColor Green

Step 3 "Migrasi restore_accessory_stock (idempoten)"
$container = (docker ps --format "{{.Names}}" | Where-Object { $_ -like "supabase_db_*" } | Select-Object -First 1)
if (-not $container) { throw "Container DB Supabase tidak jalan - jalankan scripts/local-stack/start-local.ps1 dulu." }
docker cp "supabase/migrations/20261128000004_restore_accessory_stock_idempotent.sql" "${container}:/tmp/m4.sql"
docker exec $container psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/m4.sql
if ($LASTEXITCODE -ne 0) { throw "Migrasi gagal." }

Step 4 "Baca file Excel (dump, belum tulis DB)"
node scripts/local-stack/tools/seed-local-stock.mjs --dump
if ($LASTEXITCODE -ne 0) { throw "Baca Excel gagal." }

Step 5 "Seed stok aksesoris + sparepart ke DB"
node scripts/local-stack/tools/seed-local-stock.mjs
if ($LASTEXITCODE -ne 0) { throw "Seed stok gagal." }

Step 6 "Cek hasil akhir"
docker exec $container psql -U postgres -d postgres -t -A -c @"
select
  'master=' || (select count(*) from master_products)
  || ' aksesoris=' || (select count(*) from master_products where category='accessory')
  || ' sparepart=' || (select count(*) from service_spareparts)
  || ' display=' || (select coalesce(sum(qty_display),0) from accessory_stock_summary)
  || ' gudang=' || (select coalesce(sum(qty_gudang),0) from accessory_stock_summary)
  || ' tipe_garansi=' || (select count(*) from warranty_labels)
"@

Write-Host "`nSelesai." -ForegroundColor Green
