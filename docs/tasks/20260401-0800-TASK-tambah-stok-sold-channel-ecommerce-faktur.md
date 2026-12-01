## Task: Tambah Stok — Sub-Kategori Channel Terjual + Upload Faktur E-Commerce

**Tanggal**: 2026-04-01
**Commit**: 7816765d
**Files**:
- `src/lib/admin/produk/stock-units.ts`
- `src/pages/admin/produk/TambahStokPage.tsx`

---

### Perubahan Frontend

Saat status **Terjual** dipilih di form Tambah Stok, muncul section baru **"Channel Penjualan"** yang wajib diisi:

| Pilihan | Keterangan | Field Tambahan |
|---|---|---|
| **Tokopedia** | E-Commerce | Nomor Faktur (wajib) + Upload Dokumen Faktur |
| **Shopee** | E-Commerce | Nomor Faktur (wajib) + Upload Dokumen Faktur |
| **Offline Tanpa POS** | Penjualan langsung tanpa kasir | — |

**Channel POS dan Website tidak tersedia** di form Tambah Stok — keduanya hanya bisa lewat sistem POS dan website masing-masing.

#### Field yang dikirim ke DB saat submit:
- `sold_channel` → nilai channel yang dipilih (`ecommerce_tokopedia`, `ecommerce_shopee`, atau `offline_non_pos`)
- `sold_reference_id` → nomor faktur/pesanan (hanya untuk ecommerce)
- `notes` → jika dokumen faktur berhasil diupload ke Supabase Storage, URL file diawali di field notes: `[Faktur Doc: <url>]\n<user_notes>`

#### Upload Dokumen Faktur:
Frontend mencoba upload ke Supabase Storage bucket **`ecommerce-invoices`** (bucket harus dibuat oleh Replit — lihat action di bawah).

---

### ⚠️ ACTION REPLIT — WAJIB DILAKUKAN

#### 1. Tambah nilai `offline_non_pos` ke enum `sold_channel` di Database

`sold_channel` adalah DB enum. Nilai `offline_non_pos` **belum ada** di enum saat ini.

Nilai yang sudah ada:
```sql
'pos', 'ecommerce', 'manual', 'website', 'ecommerce_tokopedia', 'ecommerce_shopee'
```

Yang perlu ditambahkan:
```sql
ALTER TYPE sold_channel ADD VALUE IF NOT EXISTS 'offline_non_pos';
```

Jalankan di Supabase SQL Editor (atau lewat migration).

#### 2. Buat Supabase Storage bucket `ecommerce-invoices`

Buat bucket baru bernama `ecommerce-invoices` dengan konfigurasi:
- **Public**: `false` (private bucket — URL hanya bisa diakses dengan service role key atau melalui signed URL)
- **File size limit**: 5 MB
- **Allowed MIME types**: `application/pdf`, `image/jpeg`, `image/png`, `image/webp`

#### 3. RLS Policy untuk bucket `ecommerce-invoices`

Tambahkan policy agar user yang authenticated bisa upload file:

```sql
-- Upload: hanya authenticated user
CREATE POLICY "Authenticated users can upload invoices"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'ecommerce-invoices');

-- Read: hanya authenticated user
CREATE POLICY "Authenticated users can read invoices"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'ecommerce-invoices');
```

#### 4. (Opsional) Update types.ts

Setelah enum ditambahkan, regenerate types atau update manual:
```ts
// Di sold_channel enum:
| "offline_non_pos"
```

Dan di `TAMBAH_STOK_CHANNELS` / `ECOMMERCE_CHANNELS` di `stock-units.ts` sudah diupdate oleh Replit.

---

### Catatan

- Kolom `sold_reference_id` sudah ada di tabel `stock_units` — tidak perlu menambah kolom baru.
- Kalau upload gagal (bucket belum ada / policy belum diset), submit tetap berhasil — data masuk tanpa URL dokumen. Tidak ada error fatal.
- File nama faktur disimpan di `notes` dengan prefix `[Faktur Doc: ...]` — ini solusi sementara. Bisa dibuatkan kolom `invoice_document_url` di masa depan.
