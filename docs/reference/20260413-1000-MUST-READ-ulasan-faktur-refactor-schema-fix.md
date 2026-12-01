# Update Brief: Refactor Ulasan & Faktur (13 April 2026)

## ⚠️ PERHATIAN: ERROR [Gagal menyimpan]
Jika muncul error "Gagal menyimpan" saat klik Simpan di Pengaturan Faktur, hal ini dikarenakan adanya kolom baru di Frontend yang belum tersedia di database Supabase (mismatch schema).

### Solusi (Jalankan di SQL Editor Supabase):
```sql
-- Tambahkan kolom baru untuk mendukung fitur penomoran Zoho style & Auto Sync
ALTER TABLE public.invoice_settings 
ADD COLUMN IF NOT EXISTS sequence_start INTEGER DEFAULT 1,
ADD COLUMN IF NOT EXISTS use_date_reset BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS number_format TEXT DEFAULT 'branch_code',
ADD COLUMN IF NOT EXISTS custom_code TEXT DEFAULT '';
```

## 🛠️ Ringkasan Perubahan

### 1. Modul Ulasan (Marketing)
- **Import Sync**: Ganti tambah manual menjadi "Import Ulasan" dari Google Maps.
- **Bulk Action**: Checkbox untuk hapus massal + fitur "Kosongkan Data".
- **UI Refresh**: Filter tabs menggunakan style "Pill Button" (seperti Stok Opname).
- **Sticky Fix**: Filter & Header tabel nempel di `top-16` (bawah navbar).

### 2. Modul Faktur (Penjualan)
- **Navigasi Cepat**: Double Click pada baris tabel untuk buka detail faktur.
- **Auto Sync URL**: Tombol satu-klik untuk menyesuaikan Base URL dokumen dengan environment saat ini (`localhost` / `vps`).
- **Custom Sequence**: Bisa atur mulai nomor dari angka tertentu (Zoho Style).
- **Format Flex**: Opsi "Tanpa Kode" (INV-000001) dan toggle "Sertakan Tanggal".
- **Dinamis S&K**: Menggunakan template profesional Ivalora. Placeholder `[Tanggal Pembelian]` dan `[Tanggal Berakhir Garansi]` otomatis terisi sesuai data transaksi.

---
*Lokasi File Utama: `src/pages/admin/marketing/UlasanPage.tsx`, `src/pages/admin/penjualan/FakturSettingsPage.tsx`*
