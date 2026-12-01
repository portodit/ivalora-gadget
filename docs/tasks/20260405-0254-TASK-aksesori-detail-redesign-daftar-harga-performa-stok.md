## Task: AksesorisDetailPage Full Redesign + StockProductsPage Performance

**Tanggal**: 2026-04-05
**Commit**: 22cccf4

---

### Bagian A: AksesorisDetailPage — Redesign Layout & Daftar Harga Beli

- `src/pages/admin/produk/AksesorisDetailPage.tsx`:
  - **Hapus constraint `max-w-3xl`** — layout sekarang full-width
  - **Kolom tabel riwayat**: dari 4 kolom → 6 kolom desktop grid: Tanggal · Keterangan · Harga/Unit · Nilai Transaksi · Masuk · Keluar
    - Grid: `grid-cols-[110px_1fr_140px_140px_56px_56px]`
    - Kolom Harga/Unit: tampilkan `unit_price` per entri (abu-abu jika null)
    - Kolom Nilai Transaksi: `unit_price × qty` — format currency
  - **Seksi "Daftar Harga Beli"** (di bawah tabel riwayat):
    - Kelompokkan entri `purchase` berdasarkan `unit_price` → array tier harga
    - Grid header: Harga Beli/Unit · Qty · Porsi · Total
    - Setiap baris tier: harga, jumlah unit, persentase dari total, total nilai
    - Baris grand total (warna berbeda): total qty semua tier + grand total nilai
    - Jika tidak ada data purchase dengan `unit_price`, tampilkan pesan kosong

---

### Bagian B: StockProductsPage — Optimasi Performa Fetch

- `src/pages/admin/produk/StockProductsPage.tsx`:
  - **`accProductIds` diubah dari `useState` → `useRef`** untuk mencegah double-fetch saat mount
  - Tambah state boolean `accIdsReady` untuk men-trigger `fetchUnits` setelah ID aksesori siap
  - **`fetchSummary` direfactor**: dari N×2 query per-status → **2 query aggregated** (satu untuk unit, satu untuk aksesori), lalu aggregasi di sisi JS
    - Query 1: semua unit stok dengan filter yang diperlukan, group by status di JS
    - Query 2: semua entri aksesori ledger, group by master_product_id di JS

### Alasan
- Double-fetch karena `accProductIds` state menyebabkan re-render → 2x network call saat load
- N query per-status terlalu lambat saat data besar — 2 aggregated query jauh lebih efisien
- Daftar Harga Beli membantu admin memahami COGS dan mendeteksi perubahan harga pemasok
