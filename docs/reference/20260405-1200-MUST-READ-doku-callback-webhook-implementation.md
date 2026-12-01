# [MUST-READ] DOKU Callback Webhook — Implementasi & Konfigurasi Lengkap

> **Dibuat:** 5 April 2026  
> **Dibuat oleh:** Replit (bukan Replit)  
> **Status:** Edge function sudah deploy & aktif di Supabase  
> **Supabase project:** `mreqldvlkkedcgyxcaon`

---

## 1. Apa yang Sudah Dikerjakan

### ✅ Edge Function `doku-callback` — BARU (2026-04-05)

**File:** `supabase/functions/doku-callback/index.ts`  
**URL live:** `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback`  
**JWT Verify:** OFF (harus OFF — DOKU memanggil tanpa JWT)

Function ini menerima notifikasi pembayaran dari DOKU setelah customer berhasil/gagal bayar.

**Alur kerja:**
```
DOKU POST ke doku-callback
  ↓ Verifikasi HMAC-SHA256 signature (Client-Id + Secret-Key)
  ↓ Parse payload: transaction.status + order.invoice_number
  ↓ Cari transaksi via transaction_code = invoice_number
  ↓ Update status transaksi: pending → paid / failed / expired
  ↓ Update stock_units: reserved → sold (jika SUCCESS)
  ↓  atau released → available (jika FAILED/EXPIRED)
  ↓ Return 200 OK ke DOKU
```

**DOKU Notification Payload (yang diterima):**
```json
{
  "transaction": {
    "status": "SUCCESS"
  },
  "order": {
    "invoice_number": "TRX-20260405-XXXX",
    "amount": 7200000
  }
}
```

**Status mapping:**
| DOKU `transaction.status` | Status di DB |
|---|---|
| `SUCCESS` | `paid` |
| `FAILED` | `failed` |
| lainnya (EXPIRED, dll) | `expired` |

**DB yang diupdate saat SUCCESS:**
```sql
-- transactions
UPDATE transactions SET status = 'paid', paid_at = now(), updated_at = now()
WHERE transaction_code = '{invoice_number}';

-- stock_units: reserved → sold
UPDATE stock_units SET stock_status = 'sold', sold_at = now()
WHERE sold_reference_id = '{transaction_id}' AND stock_status = 'reserved';
```

**DB yang diupdate saat FAILED/EXPIRED:**
```sql
-- transactions
UPDATE transactions SET status = 'failed'/'expired', updated_at = now()
WHERE transaction_code = '{invoice_number}';

-- stock_units: dilepas kembali ke available
UPDATE stock_units SET stock_status = 'available', sold_reference_id = null
WHERE sold_reference_id = '{transaction_id}' AND stock_status = 'reserved';
```

---

## 2. Supabase Secrets yang Harus Diset

> **Lokasi:** Supabase Dashboard → Settings → Edge Functions → Secrets

| Secret Name | Keterangan | Contoh |
|---|---|---|
| `DOKU_CLIENT_ID` | Client ID dari DOKU dashboard | `MCH-xxxx` (sandbox) atau angka panjang (production) |
| `DOKU_SECRET_KEY` | Secret Key dari DOKU dashboard | String panjang |
| `DOKU_ENV` | Mode environment | `sandbox` untuk test, kosong/`production` untuk live |

> **PENTING:** Tanpa `DOKU_CLIENT_ID` dan `DOKU_SECRET_KEY`, signature verification di-skip (warning di log). Harus diisi sebelum go-live.

---

## 3. Konfigurasi DOKU Dashboard

### 3a. Virtual Account — Payment Notification URL

Masuk ke **DOKU Dashboard → Virtual Account Channels → Configure** untuk setiap bank:

**URL yang diisi di semua bank:**
```
https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback
```

| Bank | Billing Type | Status Konfigurasi |
|---|---|---|
| BCA | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| BNI | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| BRI | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| Mandiri | FIX_BILL | ✅ Sudah diisi (2026-04-05) |
| CIMB Niaga | FIX_BILL / NO_BILL | ✅ Sudah diisi (2026-04-05) |
| Permata | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| BTN | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| Danamon | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| BSI | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| DOKU | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| BNC (Neo Commerce) | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| Sinarmas | FIX_BILL / NO_BILL | Isi Payment Notification URL |
| Maybank | FIX_BILL / NO_BILL | Isi Payment Notification URL |

> **Inquiry URL:** Kosongkan — tidak diperlukan untuk DOKU Checkout API.

### 3b. PayLater — Payment Notification URL

Masuk ke **DOKU Dashboard → PayLater Channels → Configure** untuk setiap provider:

| Provider | Payment Notification URL |
|---|---|
| Kredivo | `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback` |
| BRI Ceria | `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback` |
| Indodana | `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback` |
| Akulaku | `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback` |

### 3c. E-Wallet & Lainnya

E-Wallet (OVO, DANA, ShopeePay, LinkAja, DOKU Wallet), QRIS, Alfamart, Indomaret, Kartu Kredit/Debit:
- Isi Payment Notification URL jika ada field tersebut di DOKU Dashboard
- URL tetap sama: `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback`

> **Note:** Untuk DOKU Checkout API, notifikasi per-transaksi sudah dikirim via `additional_info.notification_url` di request body saat buat checkout. Konfigurasi di Dashboard adalah fallback.

---

## 4. Kolom Database Terkait

### Tabel `transactions`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `transaction_code` | text | Invoice number yang dikirim ke DOKU (dipakai untuk lookup saat callback) |
| `status` | text | `pending` → `paid` / `failed` / `expired` |
| `paid_at` | timestamptz | Diisi saat SUCCESS |
| `doku_payment_url` | text | URL halaman bayar DOKU |
| `doku_token_id` | text | Token dari DOKU |
| `doku_expired_date` | text | Expired date dari DOKU |

### Tabel `stock_units`
| Kolom | Tipe | Keterangan |
|---|---|---|
| `stock_status` | text | `available` → `reserved` (saat POS buat transaksi) → `sold` (saat callback SUCCESS) |
| `sold_reference_id` | uuid | Transaction ID, dipakai callback untuk update stock yang benar |
| `sold_at` | timestamptz | Diisi saat callback SUCCESS |

---

## 5. Alur Lengkap End-to-End

```
[Kasir di POS]
  → Pilih produk, pelanggan, metode DOKU
  → Klik "Bayar Online"

[Frontend POSPage.tsx]
  → Buat transaksi di DB (status: pending)
  → Update stock_units (stock_status: reserved, sold_reference_id: tx_id)
  → POST ke supabase/functions/v1/doku-create-checkout

[Edge Function: doku-create-checkout]
  → Generate HMAC-SHA256 signature dengan DOKU_CLIENT_ID + DOKU_SECRET_KEY
  → POST ke DOKU API /checkout/v1/payment
  → Sertakan notification_url = doku-callback URL
  → Return payment_url ke frontend

[Frontend POSPage.tsx]
  → Simpan doku_payment_url, doku_token_id, doku_expired_date ke DB
  → Navigate ke /admin/transaksi/{tx_id}

[Customer bayar via DOKU payment page]
  → Bayar VA / e-wallet / QRIS / dll

[DOKU mengirim notifikasi]
  → POST ke https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback
  → Payload: { transaction: { status: "SUCCESS" }, order: { invoice_number: "..." } }

[Edge Function: doku-callback]
  → Verifikasi signature HMAC-SHA256
  → Update transaction.status → paid
  → Update stock_units → sold
  → Return 200 OK

[Admin di TransaksiDetailPage]
  → Status transaksi otomatis berubah ke "Lunas" ✅
```

---

## 6. File-file Kunci

```
supabase/functions/doku-callback/index.ts         ← BARU — webhook handler (Replit, 2026-04-05)
supabase/functions/doku-create-checkout/index.ts  ← Sudah ada — buat checkout session
src/pages/admin/transaksi/POSPage.tsx             ← DOKU_METHODS, UI, payment flow
src/pages/admin/transaksi/TransaksiDetailPage.tsx ← Tampilkan status + tombol bayar
supabase/migrations/20260330063717_add_doku_fields.sql ← Kolom doku_* di transactions
```

---

## 7. Checklist Go-Live (Production)

- [ ] Set `DOKU_CLIENT_ID` di Supabase → Settings → Edge Functions → Secrets
- [ ] Set `DOKU_SECRET_KEY` di Supabase → Settings → Edge Functions → Secrets
- [ ] Set `DOKU_ENV` = `production` (atau hapus — default production)
- [ ] Isi Payment Notification URL di semua VA bank channels di DOKU dashboard
- [ ] Isi Payment Notification URL di semua PayLater channels di DOKU dashboard
- [ ] Verifikasi semua channels statusnya Active di DOKU production dashboard
- [ ] Test end-to-end: buat transaksi sandbox → bayar → cek status berubah ke paid
- [ ] Hubungi DOKU untuk aktivasi Akulaku Aggregator di akun production
- [ ] Setelah Akulaku aktif: hapus `comingSoon: true` dari `pl_akulaku` di POSPage.tsx

---

## 8. Troubleshooting

### Transaksi tetap pending setelah bayar
Penyebab kemungkinan:
1. `DOKU_CLIENT_ID` / `DOKU_SECRET_KEY` belum diset → signature verification fail → callback return 401
2. Payment Notification URL belum diisi di DOKU dashboard bank yang dipakai
3. `doku-callback` function error → cek Supabase Edge Function logs

### Cara cek Supabase Edge Function logs
DOKU Dashboard → Supabase Dashboard → Edge Functions → `doku-callback` → Logs

### Test callback manual (untuk development)
```bash
curl -X POST \
  https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback \
  -H "Content-Type: application/json" \
  -d '{"transaction":{"status":"SUCCESS"},"order":{"invoice_number":"TRX-TEST-001","amount":100000}}'
```
> Note: Tanpa header signature yang valid, verifikasi akan di-skip jika DOKU credentials belum diset (fallback ke warning log).
