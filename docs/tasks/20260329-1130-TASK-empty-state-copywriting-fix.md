## Task: Fix Empty State + Error State Copywriting & Smart IMEI Detection

**Tanggal**: 2026-03-29 11:30
**File**: `src/pages/admin/produk/StockProductsPage.tsx`

### Masalah yang Diperbaiki
Saat user scan/ketik IMEI yang belum ada di stok (misal: 353294703659484), halaman menampilkan
"Terjadi kesalahan saat memuat data" (error state) — padahal seharusnya "Produk Tidak Ditemukan".

### Root Cause
1. Query menggunakan `serial_number.ilike.%term%` dalam Supabase `.or()` filter.
   Jika kolom `serial_number` belum ada di Supabase cloud, query gagal → error state muncul.
2. Empty state tidak membedakan antara "search tidak ketemu" vs "memang tidak ada data" vs "filter terlalu ketat".

### Perubahan

#### 1. Query Fallback (baris ~307-354)
- `buildSearchFilter(query, includeSerial = true)` — parameter baru
- `runQueries(includeSerial)` — helper async yang re-run query dengan/tanpa serial_number
- Jika query dengan `serial_number.ilike.` error (column not found / 42703), otomatis retry tanpa serial_number
- Jika retry juga error → tampilkan error state yang benar

#### 2. Tiga Empty State Terpisah (baris ~984-1060)
- **Search aktif** (ada teks di search bar):
  - Deteksi tipe pencarian: IMEI (15 digit) / Serial (8+ alphanumeric) / General
  - Headline: "Produk Tidak Ditemukan"
  - Subtext dinamis: menyebut IMEI/serial yang dicari
  - CTA: "Tambah Produk dengan IMEI Ini" (navigate ke /admin/stok-produk/tambah) + "Reset Pencarian"
- **Filter aktif, tanpa search**:
  - Headline: "Tidak Ada yang Cocok"
  - Subtext: saran hapus/ubah filter
  - CTA: "Hapus Semua Filter" (reset semua filter sekaligus)
- **Kosong total (tidak ada filter/search)**:
  - Headline: "Belum Ada Produk di Sini"
  - Subtext: ajakan tambah produk pertama
  - CTA: "Tambah Produk Pertama" + "atau Import dari CSV"

#### 3. Error State (baris ~967-979)
- Icon: AlertCircle dalam container merah soft
- Headline: "Gagal Memuat Data"
- Subtext: "Terjadi gangguan saat mengambil data stok. Ini bukan salahmu — coba muat ulang halaman ini."
- CTA: tombol "Coba Lagi" dengan icon RefreshCw

### Tone & UX Principles
- Search not found: Netral, proaktif, tidak menghakimi → ajak aksi produktif
- Filter empty: Informatif → kasih jalan keluar (hapus filter)
- Error: Minta maaf, meyakinkan → kasih escape hatch
- Semua state punya icon visual yang konsisten dengan konteks
