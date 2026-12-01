## Task: POS — ProductCard Kembali Horizontal, Foto Kiri 72px, Info Kanan

**Tanggal**: 2026-04-05
**Commit**: e3b1ede
**Dikerjakan oleh**: Replit (Claude)

### Perubahan
- `src/pages/admin/transaksi/POSPage.tsx`:
  - `ProductCard` dikembalikan ke layout **horizontal**: foto di kiri (lebar 72px, tinggi proporsional), info produk di kanan
  - Hapus tombol "Tambah" — cukup klik card untuk menambah produk ke keranjang
  - Hapus tampilan "Di keranjang" (CheckCircle2) — visibilitas keranjang ditangani via state lain
  - Hapus label kategori (`categoryLabel`) dari card
  - Badge "No Minus" / "Minus" tetap `text-[9px]`, tambah `self-start`
  - Hapus teks severity (`minus_severity`) — cukup label "Minus" saja
  - Harga tampil sebagai `text-xs font-bold mt-auto` di bawah info

### Alasan
Layout horizontal lebih efisien ruang untuk daftar produk yang panjang dibanding vertikal.
