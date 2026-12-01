# Panduan Sinkronisasi Database (Dev -> Prod)

## Masalah yang Ditemukan (13 April 2026)
Terjadi ketidaksesuaian skema antara kode Frontend dan Database Supabase (Development). 
Kolom-kolom kritis seperti `serial_number`, `condition_status`, dan `qty_available` di tabel `stock_units` hilang/tidak ditemukan di cache skema Supabase, yang menyebabkan:
1. Gagal tambah stok Macbook/iPad (error serial_number).
2. Gagal tambah stok Aksesoris (error qty_available).
3. Muncul notifikasi "Sukses" palsu padahal data tidak tersimpan.

## Solusi yang Telah Diterapkan di Frontend
1. **Redirect Aksesoris**: Stok aksesoris kini secara otomatis disimpan ke tabel `accessory_stock_ledger` (bukan `stock_units`), mengikuti arsitektur riwayat stok yang benar.
2. **Serial Number Mapping**: Untuk Macbook/iPad, nilai Serial Number kini dipetakan ke kolom `imei` di payload sebagai *fail-safe* jika kolom `serial_number` belum dibuat di DB.

## Langkah Migrasi untuk Supabase (Dev & Production)
Sebelum melakukan build/deploy, pastikan skema database sudah lengkap. Jalankan perintah ini di Supabase SQL Editor:

### 1. Perbaikan Tabel transactions & invoices
```sql
-- Tambahkan kolom channel yang hilang di tabel transaksi
ALTER TABLE public.transactions 
ADD COLUMN IF NOT EXISTS channel sold_channel;

-- Pastikan tabel invoices juga memiliki kolom channel
ALTER TABLE public.invoices 
ADD COLUMN IF NOT EXISTS channel TEXT;
```

### 2. Perbaikan Tabel stock_units
```sql
ALTER TABLE public.stock_units 
ADD COLUMN IF NOT EXISTS serial_number TEXT,
ADD COLUMN IF NOT EXISTS condition_status TEXT DEFAULT 'no_minus',
ADD COLUMN IF NOT EXISTS qty_available INTEGER,
ADD COLUMN IF NOT EXISTS cost_price_per_unit BIGINT;
```

### 2. Pastikan Tabel accessory_stock_ledger Ada
```sql
CREATE TABLE IF NOT EXISTS public.accessory_stock_ledger (
  id                UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  master_product_id UUID    NOT NULL REFERENCES public.master_products(id) ON DELETE RESTRICT,
  transaction_date  DATE    NOT NULL DEFAULT CURRENT_DATE,
  qty               INTEGER NOT NULL,
  movement_type     TEXT    NOT NULL, -- 'purchase', 'sale', 'adjustment'
  unit_price        BIGINT,
  supplier_id       UUID    REFERENCES public.suppliers(id) ON DELETE SET NULL,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## Cara Deploy ke VPS
1. **Migration**: Jalankan SQL di atas atau gunakan `supabase migration push` jika environment VPS sudah terhubung CLI.
2. **Frontend Build**: Jalankan `npm run build` dengan kode terbaru, lalu upload folder `dist` ke server Nginx Anda.
