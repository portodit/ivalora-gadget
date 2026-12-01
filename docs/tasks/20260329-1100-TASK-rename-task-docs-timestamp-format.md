## Task: Rename Format Nama File Task Doc + Brief StockProductsPage

**Tanggal**: 2026-03-29 11:00
**Commit**: 6354573c

### Perubahan
- folder task doc — 3 file lama dengan prefix `[TASK]-` diganti ke format timestamp:
  - `[TASK]-2026-03-29-samsung-removed-scanner-filter-sticky.md` → `20260329-0900-TASK-samsung-removed-scanner-filter-sticky.md`
  - `[TASK]-2026-03-29-badge-iphone-removed-masuk-column-moved.md` → `20260329-1000-TASK-badge-iphone-removed-masuk-column-moved.md`
  - `[TASK]-2026-03-29-cards-sticky-cabang-column-hide.md` → `20260329-1030-TASK-cards-sticky-cabang-column-hide.md`
- `docs/reference/20260329-0800-MUST-READ-revamp-stok-imei-ke-stok-produk.md` — brief baru yang menjelaskan secara lengkap bahwa StockProductsPage.tsx adalah pengganti StockIMEIPage.tsx
- `scripts/github/push-to-github.mjs` — update agar scan `docs/` juga (sebelumnya hanya `src/`)

### Alasan
- Format nama file lama tidak berurutan — Replit tidak bisa membaca kronologi task
- Format baru `YYYYMMDD-HHMM-TIPE-deskripsi.md` memastikan file terbaca berurutan
- Brief MUST-READ dibuat karena Replit tidak bisa menemukan halaman "stok-produk" baru
- Push script perlu diupdate agar brief dan task docs otomatis ikut commit berikutnya
