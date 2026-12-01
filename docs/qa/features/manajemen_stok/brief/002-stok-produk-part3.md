# Brief Pengujian: Manajemen Stok Produk - Part 3 (Tambah Stok Aksesoris)
**ID:** 002-stok-produk-part3
**Fitur:** Tambah Stok Aksesoris (Qty Tracked)
**Lingkungan:** http://localhost:8080/admin/stok-produk/tambah

## Tujuan
Memastikan penambahan stok untuk kategori produk non-IMEI (Aksesoris, Case, Adaptor, dll) berjalan dengan benar. Berbeda dengan unit, aksesoris menggunakan sistem kuantitas (Quantity) di mana input yang dilakukan akan menambahkan total stok yang sudah ada di cabang terkait.

---

## Skenario Pengujian (Use Cases)

### UC 3.1: Tambah Stok Aksesoris (Normal)
- **Kondisi Awal:** Pilih Kategori "Accessory" atau produk yang tidak memiliki IMEI.
- **Langkah-langkah:**
  1. Pilih Produk "Adapter 20W USB-C".
  2. Masukkan angka pada field "Jumlah (Quantity)" (contoh: 50).
  3. Masukkan "Harga Modal/Pcs" (contoh: 150.000) dan "Harga Jual" (contoh: 350.000).
  4. Pilih Cabang dan Supplier.
  5. Klik "Simpan".
- **Expected Result:**
  - [ ] Sistem menyimpan data tanpa meminta IMEI/Serial.
  - [ ] Berhasil tersimpan dan muncul di tab "Aksesoris" pada halaman daftar stok.
  - [ ] Total stok di cabang tersebut bertambah sejumlah 50 pcs.

### UC 3.2: Validasi Input Kuantitas
- **Langkah-langkah:**
  1. Masukkan angka 0 pada kolom kuantitas.
  2. Masukkan angka negatif (misal: -5) pada kolom kuantitas.
  3. Klik "Simpan".
- **Expected Result:**
  - [ ] Sistem menampilkan pesan error "Jumlah minimal adalah 1".
  - [ ] Tombol simpan dinonaktifkan atau proses dicegah.

### UC 3.3: Penambahan Stok pada Produk yang Sama (Akumulasi)
- **Kondisi Awal:** Produk "Tempered Glass" sudah punya stok 10 di Cabang A.
- **Langkah-langkah:**
  1. Lakukan "Tambah Stok" untuk "Tempered Glass" di Cabang A sebanyak 15 pcs.
  2. Selesaikan transaksi.
- **Expected Result:**
  - [ ] Sistem tidak membuat baris Master Produk baru.
  - [ ] Sistem menambahkan record di `stock_units` (jika per record) atau mengupdate total qty sehingga menjadi 25 pcs.
  - [ ] Riwayat masuk tercatat di log/ledger stok.

---
## Catatan Tambahan
Untuk aksesoris, pastikan *tracking* harga modal konsisten. Jika ada perubahan harga modal di input terbaru, sistem harus mencatatnya tanpa merusak data harga modal pada transaksi penjualan yang sudah terjadi sebelumnya.
