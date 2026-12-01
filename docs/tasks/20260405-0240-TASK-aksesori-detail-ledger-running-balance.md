## Task: AksesorisDetailPage — Tampilkan Running Balance & Harga di Riwayat Ledger

**Tanggal**: 2026-04-05
**Commit**: d466882

### Perubahan
- `src/pages/admin/produk/AksesorisDetailPage.tsx` — Refactor tampilan riwayat ledger stok aksesori:
  - Tambahkan kolom **running balance** (saldo berjalan) yang dihitung client-side dari urutan entri terlama ke terbaru
  - Tampilkan informasi harga beli per unit pada baris entri tipe `purchase`
  - Perbaiki responsivitas UI — kolom grid pada tabel ledger disesuaikan agar tidak overflow di layar kecil
  - Tambahkan badge tipe transaksi (`purchase` / `usage`) dengan warna berbeda (hijau/merah)

### Alasan
- Admin perlu melihat saldo stok pada setiap titik waktu (bukan hanya saldo akhir)
- Riwayat tanpa running balance sulit diaudit jika terjadi selisih
- Harga pembelian perlu terlihat per entri untuk rekonsiliasi cost
