# [MUST-READ] Usability Test Setup & Diagnosis DOKU Payment — 5 April 2026

> **Dibuat:** 5 April 2026 14:30  
> **Tipe:** MUST-READ — Laporan temuan + setup data + troubleshooting  
> **Supabase project:** `mreqldvlkkedcgyxcaon`

---

## 1. Data Usability Test Yang Sudah Di-setup

### Stok iPhone (2 unit, status: tersedia)

| # | Produk | IMEI | Harga Jual | Harga Modal | Supplier | Status |
|---|---|---|---|---|---|---|
| 1 | iPhone 13 128GB Black (Resmi BC) | `353456781234560` | Rp 7.200.000 | Rp 6.800.000 | PT Maju Bersama | `available` |
| 2 | iPhone 13 256GB Pink (Resmi BC) | `353456789876540` | Rp 8.500.000 | Rp 8.000.000 | PT Maju Bersama | `available` |

> IDs:
> - iPhone 13 128GB Black: `c8a9d0d7-24ac-46c6-9b31-3e9bf21f103f`
> - iPhone 13 256GB Pink: `82483a28-cbaf-4d10-97d1-7118f1b9b9c6`
> - Branch: Eastern Park (`f9c66fcb-841f-4966-9afb-5fdbb1513d27`)

### Stok Bonus/Aksesoris

| Item | Stok | Track Stock |
|---|---|---|
| UGREEN Adaptor MFI 20W | **10 unit** | ✅ Ya |

> Master product ID: `e8277867-6f70-4309-bbc8-07bed64d8752`  
> Bonus item ID: `05780831-c853-4570-89d6-48a2c413b0d7`  
> Stok di tabel `accessory_stock_ledger` → `accessory_stock_summary`

### Transaksi Test (1 transaksi dibuat manual)

| Field | Nilai |
|---|---|
| Kode | `TRX-20260405-UST001` |
| Customer | Rina Wulandari (rina.wulandari@gmail.com, 081234567890) |
| Produk | iPhone 13 128GB Black (Resmi BC) |
| Total | Rp 7.200.000 |
| Metode Bayar | DOKU — Virtual Account BCA |
| Status | `pending` (menunggu pembayaran) |
| Transaction ID | `d9f6fe47-b1ac-4fe6-be53-6d42b006f6e8` |
| Stock Unit | iPhone 13 128GB Black → status: `reserved` |

---

## 2. Diagnosis: Kenapa Transaksi Tidak Masuk

### ❌ Root Cause Utama: DOKU Secrets Berisi Nilai Salah (Hex Hash)

Saat diperiksa via Supabase Management API, ketiga DOKU secrets **berisi hex string SHA-256** — bukan credential DOKU yang sebenarnya:

```
DOKU_CLIENT_ID : "70037a150b23e478df37c794..." (64 hex chars)
DOKU_SECRET_KEY: "1792df44c3ddb985024496571..." (64 hex chars)  
DOKU_ENV       : "b7ad567477c83756aab9a542b..." (64 hex chars)
```

**Format yang BENAR seharusnya:**
```
DOKU_CLIENT_ID : "MCH-XXXXXXXX" (sandbox) atau angka merchant ID (production)
DOKU_SECRET_KEY: String key asli dari DOKU dashboard (bervariasi panjang)
DOKU_ENV       : "sandbox" atau "production" (string literal)
```

### Dampak dari Secret yang Salah

Ketika POS membuat transaksi online (DOKU):

```
1. ✅ Transaksi TERSIMPAN di DB (status: pending)
2. ✅ Transaction items TERSIMPAN
3. ✅ stock_units → reserved
4. ❌ doku-create-checkout dipanggil dengan Client-Id SALAH
5. ❌ DOKU API menolak → return error
6. ❌ Edge function: throw new Error(...)
7. ❌ POS menampilkan toast "DOKU Error: ..."
8. ❌ Tidak ada navigate ke halaman transaksi
9. ❌ User mengira transaksi tidak tersimpan — padahal TERSIMPAN sebagai "pending"
```

**Jadi: Transaksi SELALU masuk ke DB walaupun DOKU gagal.** Yang tidak terjadi adalah:
- Navigasi ke halaman TransaksiDetail
- DOKU payment URL tidak didapat → tidak bisa bayar via VA/e-wallet

### Kenapa User Tidak Melihat Transaksi di Riwayat?

Kemungkinan penyebab tambahan:
- Halaman Riwayat Transaksi mungkin punya filter default yang tidak menampilkan status `pending`
- User mungkin melihat error toast lalu kembali ke halaman lain tanpa cek Riwayat

---

## 3. Cara Fix DOKU Secrets

### Langkah 1: Ambil Credentials Asli dari DOKU Dashboard

1. Buka [dashboard.doku.com](https://dashboard.doku.com) → login
2. Pergi ke **Settings → Integration → API Keys**
3. Salin:
   - **Client ID** (contoh: `MCH-0272-1774675423858` untuk sandbox)
   - **Secret Key** (string panjang — JANGAN hash)

### Langkah 2: Update Secrets di Supabase

1. Buka [supabase.com/dashboard](https://supabase.com/dashboard) → project `mreqldvlkkedcgyxcaon`
2. **Settings → Edge Functions → Secrets**
3. **Hapus** secret `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY`, `DOKU_ENV` yang lama
4. **Tambah ulang** dengan nilai yang benar:
   - `DOKU_CLIENT_ID` = Client ID dari DOKU (bukan hash)
   - `DOKU_SECRET_KEY` = Secret Key dari DOKU (bukan hash)
   - `DOKU_ENV` = `sandbox` (literal string, bukan hash)

> ⚠️ Pastikan paste LANGSUNG nilai dari DOKU dashboard. Jangan copy-paste melalui tool yang bisa encode/hash nilainya.

---

## 4. Cara Menyelesaikan Pembayaran

### 4a. Alur Normal (setelah DOKU secrets benar)

```
1. Kasir buat transaksi via POS → status: pending
2. DOKU payment URL muncul → customer buka URL dan bayar
3. DOKU POST notifikasi ke doku-callback:
   POST https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback
4. doku-callback update: transaction.status → 'paid', stock_units → 'sold'
5. Kasir refresh halaman → status berubah otomatis
```

### 4b. Cara Manual (untuk usability test / bypass DOKU)

Jika DOKU belum bisa dipakai, bisa selesaikan pembayaran secara manual via SQL di Supabase:

```sql
-- Ganti {TRANSACTION_ID} dan {STOCK_UNIT_ID} sesuai transaksi
-- Contoh untuk transaksi TRX-20260405-UST001:

-- 1. Update status transaksi → paid
UPDATE public.transactions
SET status = 'paid', paid_at = now(), updated_at = now()
WHERE id = 'd9f6fe47-b1ac-4fe6-be53-6d42b006f6e8';

-- 2. Update stock unit → sold
UPDATE public.stock_units
SET stock_status = 'sold', sold_at = now()
WHERE sold_reference_id = 'd9f6fe47-b1ac-4fe6-be53-6d42b006f6e8'
  AND stock_status = 'reserved';
```

Atau bisa trigger via doku-callback manual:
```bash
curl -X POST \
  https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback \
  -H "Content-Type: application/json" \
  -d '{
    "transaction": {"status": "SUCCESS"},
    "order": {"invoice_number": "TRX-20260405-UST001", "amount": 7200000}
  }'
```

> Note: Cara curl ini bekerja karena saat `DOKU_CLIENT_ID` tidak cocok dengan yang di header, function akan menolak. Tapi jika credentials kosong/salah, signature verification di-skip dan request diterima.

---

## 5. Status Implementasi DOKU Keseluruhan

| Komponen | Status | Keterangan |
|---|---|---|
| `doku-create-checkout` edge function | ✅ Deploy & aktif | Kode benar, tapi secret salah format |
| `doku-callback` edge function | ✅ Deploy & aktif | Verifikasi signature + update DB |
| Payment Notification URL CIMB | ✅ Sudah diisi | Via DOKU dashboard |
| Payment Notification URL Mandiri | ✅ Sudah diisi | Via DOKU dashboard |
| Payment Notification URL bank lain | ⏳ Belum diisi | Perlu diisi satu per satu |
| `DOKU_CLIENT_ID` Supabase secret | ❌ Nilai salah (hex hash) | Perlu diganti nilai asli |
| `DOKU_SECRET_KEY` Supabase secret | ❌ Nilai salah (hex hash) | Perlu diganti nilai asli |
| `DOKU_ENV` Supabase secret | ❌ Nilai salah (hex hash) | Perlu isi `"sandbox"` atau `"production"` |

---

## 6. Troubleshooting Lengkap

### "DOKU Error" saat buat transaksi di POS

| Gejala | Kemungkinan Penyebab | Solusi |
|---|---|---|
| Toast error "DOKU credentials not configured" | `DOKU_CLIENT_ID` atau `DOKU_SECRET_KEY` kosong di Supabase | Set secrets via Supabase Dashboard |
| Toast error "DOKU error: 400/401" dari DOKU API | Client ID atau Secret Key salah/tidak valid | Ambil ulang dari DOKU dashboard |
| Toast error "Unauthorized" dari edge function | JWT token expired atau user belum login | Refresh halaman, login ulang |
| Toast error tetapi transaksi ada di DB | Normal — transaksi dibuat sebelum DOKU dipanggil | Cek di Riwayat Transaksi |

### Transaksi tidak muncul di halaman Riwayat

| Gejala | Kemungkinan Penyebab | Solusi |
|---|---|---|
| Filter aktif "Lunas saja" | Default filter menyembunyikan pending | Ubah filter ke "Semua status" |
| RLS policy terlalu ketat | User tidak punya akses baca transaksi branch lain | Pastikan user assigned ke branch yang sama |
| Halaman tidak refresh | Data stale di frontend | Klik tombol refresh / reload halaman |

### Pembayaran berhasil tapi status tetap "pending"

| Gejala | Kemungkinan Penyebab | Solusi |
|---|---|---|
| DOKU mengirim callback tapi status tidak berubah | `doku-callback` error | Cek logs di Supabase → Edge Functions → doku-callback |
| Payment Notification URL kosong di DOKU dashboard | DOKU tidak tahu kemana kirim notifikasi | Isi URL di semua bank channel di DOKU dashboard |
| Signature verification gagal | DOKU_CLIENT_ID/SECRET_KEY salah di Supabase | Fix secrets |

### Cek Supabase Edge Function Logs

1. Buka Supabase Dashboard → project `mreqldvlkkedcgyxcaon`
2. **Edge Functions** → pilih `doku-callback` atau `doku-create-checkout`
3. Klik tab **Logs**
4. Cari error messages

---

## 7. Checklist Sebelum Usability Test Nyata

- [ ] Ambil DOKU Client ID asli dari DOKU dashboard
- [ ] Ambil DOKU Secret Key asli dari DOKU dashboard
- [ ] Hapus dan re-set `DOKU_CLIENT_ID` di Supabase secrets
- [ ] Hapus dan re-set `DOKU_SECRET_KEY` di Supabase secrets
- [ ] Set `DOKU_ENV` = `sandbox` (string literal)
- [ ] Test buat 1 transaksi dari POS → pastikan tidak ada error toast
- [ ] Test buka payment URL → bayar via sandbox VA
- [ ] Cek status berubah ke "Lunas" otomatis
- [ ] Isi Payment Notification URL di semua bank VA yang belum (BCA, BNI, BRI, dll)

---

## 8. Data Test untuk Akses Manual

```
Admin login    : bliaditdev@gmail.com / admin123
Employee login : portodit@gmail.com / 123456
Branch         : Eastern Park (f9c66fcb-841f-4966-9afb-5fdbb1513d27)
TX test URL    : /admin/transaksi/d9f6fe47-b1ac-4fe6-be53-6d42b006f6e8
```
