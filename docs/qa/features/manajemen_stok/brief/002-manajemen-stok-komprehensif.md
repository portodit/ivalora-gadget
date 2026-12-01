# Brief Pengujian: Manajemen Stok Produk (Komprehensif)
**ID:** 002-manajemen-stok-komprehensif
**Fitur:** Stok Produk (Unit & Aksesoris)
**Lingkungan:** http://localhost:8080/admin/stok-produk

---

## Part 1: Navigasi, Layout & Filter (Dashboard Stok)

### Usecase 1.1: Verifikasi Layout Sticky & Page Scroll
- **Tujuan:** Memastikan perbaikan layout (Navbar, Filter Bar, Header Tabel) tetap terlihat saat scroll.
- **Langkah:**
    1. Buka halaman `/admin/stok-produk`.
    2. Scroll halaman ke bawah sampai melewati 20 baris data.
- **Expected Result:**
    - [ ] TopNavbar tetap di posisi paling atas (sticky).
    - [ ] Filter Bar (Search, Cabang, Kategori) tetap menempel tepat di bawah TopNavbar (sticky top-16).
    - [ ] Header Tabel tetap melayang di bawah Filter Bar.

### Usecase 1.2: Search & Filter Dinamis
- **Langkah:**
    1. Cari keyword "iPhone 13" di search bar.
    2. Filter berdasarkan Cabang "Eastern Park".
    3. Filter Kategori "iPad".
    4. Filter Tanggal (pilih rentang 7 hari terakhir).
- **Expected Result:**
    - [ ] Data terupdate secara real-time tanpa refresh halaman penuh.
    - [ ] Badge "Info Bar" menampilkan teks filter yang aktif dengan benar.
    - [ ] Tombol "Tampilkan Default" muncul dan berfungsi mereset semua filter.

---

## Part 2: Tambah Stok Unit (iPhone/IMEI Tracked)

### Usecase 2.1: Single Entry (Manual Input)
- **Input:** 1 Unit iPhone 14 Pro, Kondisi: No Minus, Harga Modal: 10jt, Harga Jual: 12jt.
- **Expected Result:**
    - [ ] Berhasil tersimpan dan muncul di tabel stok teratas.
    - [ ] Log aktivitas mencatat penambahan stok unit.

### Usecase 2.2: Bulk Entry - Mode "Same All"
- **Input:** 5 IMEI iPhone 15, Harga Modal & Jual sama untuk semua.
- **Expected Result:**
    - [ ] 5 Baris baru tercipta di database dengan IMEI berbeda namun spesifikasi harga/kondisi identik.

### Usecase 2.3: Bulk Entry - Mode "Diff All"
- **Input:** 3 IMEI iPhone, masing-masing dengan harga dan kondisi berbeda (Misal: IMEI 1 No Minus, IMEI 2 Minus Lecet).
- **Expected Result:**
    - [ ] Validasi berhasil membedakan atribut tiap unit dalam satu kali submit.

### Usecase 2.4: Validasi Duplikasi IMEI
- **Langkah:** Coba input IMEI yang sudah ada di database atau IMEI ganda dalam satu form bulk.
- **Expected Result:**
    - [ ] Muncul peringatan error/validasi visual (border merah) pada kolom IMEI yang bermasalah.
    - [ ] Tombol "Simpan" terkunci hingga error diperbaiki.

---

## Part 3: Tambah Stok Aksesoris (Qty Tracked)

### Usecase 3.1: Tambah Stok Qty
- **Input:** Case iPhone 13, Tambah 20 pcs, Supplier: ABC.
- **Expected Result:**
    - [ ] Stok bertambah secara akumulatif.
    - [ ] Harga modal rata-rata terhitung dengan benar (jika ada logika FIFO/Average).

### Usecase 3.2: Integrasi Supplier & SKU Baru
- **Langkah:** Tambah stok menggunakan Supplier Baru (buat dari form) dan SKU (Master Produk) Baru secara inline.
- **Expected Result:**
    - [ ] Supplier baru otomatis terdaftar di tabel `suppliers`.
    - [ ] Master produk baru otomatis terdaftar tanpa harus pindah halaman.

---

## Part 4: Relasi Fitur (POS & Ecommerce)
- **Tujuan:** Memastikan data stok tersaji dengan benar untuk dikonsumsi fitur lain.
- **Expected Result:**
    - [ ] Stok berstatus "Available" muncul di modul POS (Point of Sale).
    - [ ] Harga jual di Master Produk terupdate/sinkron dengan input stok terakhir (jika diatur demikian).
