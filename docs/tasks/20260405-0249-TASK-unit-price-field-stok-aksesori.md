## Task: Tambah Field Harga Beli/Unit di Modal Tambah Stok Aksesori

**Tanggal**: 2026-04-05
**Commit**: 6014f2f

### Perubahan
- `src/pages/admin/produk/StockProductsPage.tsx`:
  - Tambah state `addStockPrice` (string) di dalam modal tambah stok aksesori
  - Tambah input "Harga Beli per Unit (opsional)" di UI modal — type number, placeholder, reset saat modal tutup/sukses
  - Saat insert ke `accessory_stock_ledger`, sertakan `unit_price: Number(addStockPrice) > 0 ? Number(addStockPrice) : null`
  - Fetch data `unit_price` dari ledger untuk membangun `priceRangeMap` (min/max per `master_product_id`) — dipakai di summary card tiap aksesori
- `src/pages/admin/produk/AksesorisDetailPage.tsx`:
  - Sama persis: tambah field "Harga Beli per Unit (opsional)" di modal tambah stok di halaman detail aksesori
  - Reset state `unit_price` saat modal ditutup atau berhasil simpan

### Aturan Penting
- `unit_price` hanya dikirim untuk `movement_type = 'purchase'`
- Nilai 0 atau kosong → kirim `null` (bukan angka 0)
- Kolom `unit_price` sudah ada di tabel `accessory_stock_ledger` (nullable numeric) — tidak perlu migrasi
