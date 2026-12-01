## Task: Cards Status Sticky, Kolom Cabang Auto-Hide, Nama Produk Semibold

**Tanggal**: 2026-03-29
**Commit**: 93bf15d4

### Perubahan
- `src/pages/admin/produk/StockProductsPage.tsx`:
  - Cards status (Semua/Tersedia/Dipesan/dst) + filter panel digabung dalam satu `sticky top-16 z-20 bg-background` wrapper — keduanya tidak hilang saat scroll
  - Kolom "Cabang" di tabel: hanya tampil saat `filterBranch === "all"`. Kalau filter cabang aktif → kolom Cabang disembunyikan otomatis (header + setiap baris tbody)
  - Nama produk: dari `font-bold` → `font-semibold`

### Alasan
- Cards status sering terlewati saat halaman scroll — user minta cards ikut sticky
- Kolom Cabang tidak relevan saat sudah filter satu cabang spesifik
- Nama produk semibold lebih sesuai hierarki visual
