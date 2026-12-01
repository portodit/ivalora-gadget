## Task: POS — ProductCard Layout Vertikal 4:5, Grid 4 Kolom

**Tanggal**: 2026-04-05
**Commit**: 6e44eda
**Dikerjakan oleh**: Replit (Claude)

### Perubahan
- `src/pages/admin/transaksi/POSPage.tsx`:
  - `ProductCard` diubah ke layout **vertikal** dengan aspek rasio foto **4:5**
  - Grid produk ditetapkan **4 kolom** (`grid-cols-4`)
  - Foto produk menempati area atas card, informasi produk di bawah
  - Badge "No Minus" / "Minus" diperkecil (`text-[9px]`)
  - Tampilkan harga di bawah info produk, tanpa tombol "Tambah" terpisah

### Catatan
Commit ini merupakan iterasi awal yang kemudian di-revisi di commit e3b1ede (kembali ke layout horizontal).
