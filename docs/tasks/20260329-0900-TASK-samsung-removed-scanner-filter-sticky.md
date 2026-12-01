## Task: Hapus Samsung, Scanner-only Search, Filter & Header Sticky

**Tanggal**: 2026-03-29
**Commit**: d828f7a9

### Perubahan
- `src/lib/master-products.ts` — Hapus `"samsung"` dari `ProductCategory`, `CATEGORY_LABELS`, `IMEI_STOCK_CATEGORIES`, `UNIT_TRACKED_CATEGORIES`. IMEI tracking kini hanya untuk iPhone.
- `src/hooks/use-barcode-scanner.ts` — Rewrite hook: callback-based (bukan ref), scanner-only trigger (karakter cepat <50ms + Enter = scanner). Mengetik normal tidak memicu search.
- `src/pages/admin/produk/StockProductsPage.tsx`:
  - Filter selalu tampil semua (tidak collapse) — seri model disabled saat belum pilih kategori
  - Filter row full-width (`flex-1` pada semua filter)
  - Column Durasi dihapus dari tabel → dipindah sebagai chip Clock inline di sel Produk (dengan tooltip)
  - Tgl Masuk + Cabang jadi `font-semibold text-foreground` (bold hitam)
  - Table `thead` sticky (`sticky top-0 z-10`)

### Alasan
- Ivalora tidak menjual Android/Samsung — kategori dihapus dari seluruh frontend
- Scanner barcode sebelumnya mengganggu saat user mengetik normal di input lain
- Filter yang selalu tampil mengurangi klik ekstra untuk akses filter
- Durasi lebih natural sebagai info inline produk daripada kolom terpisah
