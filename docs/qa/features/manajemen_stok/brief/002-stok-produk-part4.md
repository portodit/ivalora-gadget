# Brief Pengujian: Manajemen Stok Produk - Part 4 (Relasi POS & E-commerce)
**ID:** 002-stok-produk-part4
**Fitur:** Integrasi Data Stok (Downstream)
**Lingkungan:** http://localhost:8080/admin/penjualan/pos & http://localhost:8080/katalog

## Tujuan
Memastikan data stok yang dikelola di modul "Manajemen Stok" tersaji secara akurat dan konsisten saat dikonsumsi oleh fitur kasir (POS) untuk penjualan offline dan fitur katalog untuk penjualan online.

---

## Skenario Pengujian (Use Cases)

### UC 4.1: Visibilitas Stok Unit di POS (Point of Sale)
- **Langkah-langkah:**
  1. Tambahkan 1 unit iPhone (IMEI: 111222333) dengan status "Available" di Cabang A.
  2. Buka menu POS, pilih Cabang A.
  3. Cari "iPhone" atau scan IMEI 111222333.
- **Expected Result:**
  - [ ] Unit tersebut muncul di daftar pilihan barang POS.
  - [ ] Detail kondisi (Minus/No Minus) dan harga jual tampil sesuai data stok.

### UC 4.2: Filter Otomatis Stok "Non-Available"
- **Langkah-langkah:**
  1. Di halaman stok, ubah status unit (IMEI: 111222333) menjadi "Reserved" (Dipesan) atau "Service".
  2. Kembali ke menu POS, cari lagi unit tersebut.
- **Expected Result:**
  - [ ] Unit tersebut **tidak boleh muncul** di daftar barang yang bisa dijual di POS.
  - [ ] Jika IMEI diketik manual, sistem menampilkan pesan "Barang tidak tersedia atau sudah dipesan".

### UC 4.3: Akurasi Stok Aksesoris di POS
- **Langkah-langkah:**
  1. Cek stok "Case iPhone" di cabang A (misal: ada 5 pcs).
  2. Di POS, lakukan penjualan 2 pcs "Case iPhone".
  3. Selesaikan transaksi penjualan.
  4. Kembali ke halaman Manajemen Stok.
- **Expected Result:**
  - [ ] Sisa stok aksesoris di halaman manajemen stok otomatis berkurang menjadi 3 pcs.
  - [ ] Status stok tetap "Available" (selama qty > 0).

### UC 4.4: Sinkronisasi Stok ke Katalog (E-commerce)
- **Langkah-langkah:**
  1. Tambahkan stok baru untuk produk yang tampil di halaman depan website.
  2. Buka halaman katalog produk tersebut sebagai pengunjung/customer.
- **Expected Result:**
  - [ ] Status "Ready Stock" atau jumlah stok (jika ditampilkan) ter-update secara otomatis sesuai database stok terbaru.

---
## Kesimpulan Pengujian (Final Review)
Jika Part 1 sampai Part 4 lulus, maka modul Manajemen Stok Ivalora Gadget dinyatakan **STABLE** dan siap untuk operasional penuh (Production).
