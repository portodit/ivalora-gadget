# Spesifikasi Seeder — Ivalora Gadget Database

## Overview

File seed berada di: `supabase/seed.sql`

Seeder ini berisi data master yang dibutuhkan aplikasi agar bisa berjalan dengan benar. Tanpa data ini, halaman produk, diskon, cabang, dan label stok akan kosong.

---

## Cara Menjalankan Seeder dari Replit

### Prasyarat
- Akses ke Supabase SQL Editor: https://supabase.com/dashboard/project/zmupdnkvtfvamlskdagb/sql

### Langkah Manual (dari Replit):
1. Buka file `supabase/seed.sql` di repo
2. Copy seluruh isinya
3. Paste ke Supabase SQL Editor
4. Klik **RUN**

### Langkah Otomatis via Supabase CLI:
```bash
# Install supabase CLI dulu (kalau belum)
npm install -g supabase

# Login
supabase login

# Link ke project
supabase link --project-ref zmupdnkvtfvamlskdagb

# Jalankan seed
supabase db seed
```

---

## Tabel yang Di-seed

| Tabel | Deskripsi | Baris |
|-------|-----------|-------|
| `branches` | Data cabang toko | 1 |
| `stock_status_labels` | Label status stok (Tersedia, Dipesan, dll) | 7 |
| `bonus_products` | Produk bonus yang bisa dipilih (bubble wrap, TG, dll) | 8 |
| `master_products` | Katalog produk utama (iPhone, Samsung, iPad, dll) | 229 |
| `discount_codes` | Kode diskon yang tersedia | 8 |

---

## Sifat Seeder: IDEMPOTENT

File seed menggunakan `ON CONFLICT (id) DO NOTHING` di setiap tabel.
Artinya:
- Aman dijalankan berulang kali
- Tidak akan duplikat data yang sudah ada
- Hanya akan insert baris yang belum ada

---

## Ketika Deploy Ulang / Database Reset

Jika perlu reset dan seed ulang dari nol:
1. Di Supabase → Reset database (Settings > Database > Reset)
2. Jalankan migration Replit terlebih dahulu
3. Baru jalankan `supabase/seed.sql`

> ⚠️ JANGAN jalankan seed sebelum migration selesai — schema harus ada dulu

---

## Auto-seed saat Deploy (Replit)

Lihat file: `docs/reference/schema-seed-data-master.md`
untuk instruksi bagaimana Replit mengkonfigurasi seed otomatis di pipeline deploy mereka.

---

## Verifikasi Data

Jalankan query ini di Supabase SQL Editor untuk memastikan data sudah masuk:

```sql
SELECT 'branches' as tabel, COUNT(*) as jumlah FROM branches
UNION ALL SELECT 'stock_status_labels', COUNT(*) FROM stock_status_labels
UNION ALL SELECT 'bonus_products', COUNT(*) FROM bonus_products
UNION ALL SELECT 'master_products', COUNT(*) FROM master_products
UNION ALL SELECT 'discount_codes', COUNT(*) FROM discount_codes;
```

Expected:
| tabel | jumlah |
|-------|--------|
| branches | ≥ 1 |
| stock_status_labels | ≥ 7 |
| bonus_products | ≥ 8 |
| master_products | ≥ 229 |
| discount_codes | ≥ 8 |

