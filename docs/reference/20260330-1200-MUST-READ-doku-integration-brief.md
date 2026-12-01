# [MUST-READ] DOKU Payment Integration — Brief & Konfigurasi Lengkap

> Dibuat: 30 Maret 2026
> Berlaku untuk: Replit production environment
> Supabase project: `mreqldvlkkedcgyxcaon`
> DOKU merchant: `BRN-0272-1774675423858` (sandbox)

---

## 1. Overview Integrasi

IVALORA-GADGET menggunakan **DOKU Checkout** sebagai payment gateway untuk transaksi online dari POS (`/admin/transaksi/pos`). Alur:

1. Kasir memilih produk + pelanggan + metode DOKU di POS
2. Frontend memanggil Supabase Edge Function `doku-create-checkout`
3. Edge function generate DOKU signature + kirim ke DOKU API → dapat `payment_url`
4. Kasir/pelanggan membuka `payment_url` di popup → bayar
5. DOKU kirim notifikasi ke `doku-callback` edge function
6. Status transaksi di-update di database

---

## 2. Environment & Secrets

| Secret | Keterangan |
|---|---|
| `DOKU_CLIENT_ID` | Client ID dari DOKU dashboard |
| `DOKU_SECRET_KEY` | Secret key dari DOKU dashboard |
| `DOKU_ENV` | `sandbox` untuk sandbox, kosong/`production` untuk live |
| `SUPABASE_URL` | Auto-inject oleh Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Auto-inject oleh Supabase |

Semua secret di atas sudah terset di Supabase Edge Function secrets.

---

## 3. Edge Functions DOKU

### `doku-create-checkout`
**Path:** `supabase/functions/doku-create-checkout/index.ts`

Membuat DOKU Checkout session. Dipanggil dari POSPage saat kasir klik "Bayar Online".

**Request body:**
```json
{
  "transactionCode": "TRX-...",
  "transactionId": "uuid",
  "total": 150000,
  "customerName": "Budi",
  "customerEmail": "budi@email.com",
  "customerPhone": "08123456789",
  "customerId": "uuid-or-G-phone",
  "items": [{ "label": "iPhone 15", "price": 150000 }],
  "paymentMethodTypes": ["PEER_TO_PEER_KREDIVO"],
  "callbackUrl": "https://...",
  "isPayLater": true
}
```

**Logika penting:**
- `customerId`: Jika user terdaftar → UUID user. Jika tamu → `G-{nomor_hp}` (max 50 char)
- `customerPhone`: Auto-normalize `08xx` → `628xx` via `normalizePhone()`
- `isPayLater: true` → server-side validate bahwa `customerEmail` dan `customerPhone` wajib ada
- `notification_url` otomatis diisi ke `doku-callback` edge function

### `doku-callback`
**Deployed di:** `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback`
**JWT verify:** OFF (`--no-verify-jwt`)

Menerima notifikasi payment dari DOKU/PayLater providers. URL ini dimasukkan ke DOKU dashboard sebagai **Payment Notification URL** untuk semua channel PayLater.

### `doku-check-status`
Endpoint untuk polling status pembayaran DOKU (dipakai di TransaksiDetailPage).

---

## 4. Metode Pembayaran yang Didukung

### Virtual Account (13 bank)
| Bank | DOKU Method Key |
|---|---|
| BCA | `VIRTUAL_ACCOUNT_BCA` |
| BNI | `VIRTUAL_ACCOUNT_BNI` |
| BRI | `VIRTUAL_ACCOUNT_BRI` |
| Mandiri | `VIRTUAL_ACCOUNT_BANK_MANDIRI` |
| Permata | `VIRTUAL_ACCOUNT_BANK_PERMATA` |
| CIMB | `VIRTUAL_ACCOUNT_BANK_CIMB` |
| Danamon | `VIRTUAL_ACCOUNT_BANK_DANAMON` |
| BTN | `VIRTUAL_ACCOUNT_BTN` |
| BSI | `VIRTUAL_ACCOUNT_BANK_SYARIAH_MANDIRI` |
| Allobank | `VIRTUAL_ACCOUNT_ALLO` |
| Neo Commerce | `VIRTUAL_ACCOUNT_NEO_COMMERCE` |
| Jago | `VIRTUAL_ACCOUNT_JAGO` |
| DOKU | `VIRTUAL_ACCOUNT_DOKU` |

### E-Wallet (5)
| Wallet | DOKU Method Key |
|---|---|
| OVO | `EMONEY_OVO` |
| DANA | `EMONEY_DANA` |
| ShopeePay | `EMONEY_SHOPEEPAY` |
| LinkAja | `EMONEY_LINKAJA` |
| DOKU Wallet | `EMONEY_DOKU` |

### PayLater (4)
| Provider | DOKU Method Key | Model | Mandatory Fields | Status |
|---|---|---|---|---|
| Kredivo | `PEER_TO_PEER_KREDIVO` | Direct | name, email, phone | ✅ Aktif |
| BRI Ceria | `PEER_TO_PEER_BRI_CERIA` | Direct | name | ✅ Aktif |
| Indodana | `PEER_TO_PEER_INDODANA` | Direct | name, email, phone | ✅ Aktif |
| Akulaku | `PEER_TO_PEER_AKULAKU` | **Aggregator** | name, email, phone, id | ⏳ Segera Hadir |

### Lainnya
| Metode | DOKU Method Key |
|---|---|
| QRIS | `QRIS` |
| Alfamart | `ONLINE_TO_OFFLINE_ALFA` |
| Indomaret | `ONLINE_TO_OFFLINE_INDOMARET` |
| Kartu Kredit/Debit | `CREDIT_CARD` |

---

## 5. Konfigurasi DOKU Dashboard yang Sudah Dilakukan

### Payment Notification URL (Paylater Channels)
Masuk ke **DOKU Dashboard → Paylater Channels → Configure** untuk setiap channel:

| Channel | Payment Notification URL | Status |
|---|---|---|
| Kredivo | `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback` | Perlu diisi |
| BRI Ceria | `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback` | Perlu diisi |
| Indodana | `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback` | Perlu diisi |
| Akulaku | `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback` | Sudah diisi, tunggu aktivasi DOKU |

### Akulaku — Aggregator Model
Akulaku menggunakan model **Aggregator** (bukan Direct). Ini berarti:
- Butuh aktivasi manual dari tim DOKU untuk merchant
- Sementara ini di UI ditandai **"Segera Hadir"** (disabled, tidak bisa dipilih)
- Setelah DOKU mengaktifkan: hapus `comingSoon: true` dari `pl_akulaku` di `DOKU_METHODS` array di `POSPage.tsx`

---

## 6. Validasi PayLater di UI & Edge Function

### UI (POSPage.tsx)
- `isPayLater` diturunkan dari `selectedDokuMethod.section === "paylater"`
- `canProceed()` memblok tombol Bayar jika customer tamu tidak mengisi email saat PayLater dipilih
- Field email menampilkan asterisk `*` dan border merah jika PayLater aktif tapi email kosong

### Edge Function
- Field `isPayLater: true` dikirim dari frontend
- Server-side validation: return HTTP 400 jika `isPayLater` tapi email/phone kosong

---

## 7. Mandatory Customer Fields per Metode

| Field | Metode |
|---|---|
| `customer.name` | Semua PayLater (Kredivo, BRI Ceria, Indodana, Akulaku) |
| `customer.email` | Kredivo, Indodana |
| `customer.phone` | Kredivo, Indodana, Akulaku |
| `customer.id` | Akulaku (wajib untuk Aggregator model) |

---

## 8. Normalisasi Nomor HP

Fungsi `normalizePhone()` di edge function:
```
08xxxxxxxxxx → 628xxxxxxxxxx
8xxxxxxxxxx  → 628xxxxxxxxxx
628xxxxxxxxxx → 628xxxxxxxxxx (tidak berubah)
```

---

## 9. Checklist Sebelum Go-Live (Production)

- [ ] Ganti `DOKU_ENV` dari `sandbox` ke `production` di Supabase secrets
- [ ] Update `DOKU_CLIENT_ID` dan `DOKU_SECRET_KEY` ke credentials production
- [ ] Verifikasi semua channel PayLater statusnya Active di DOKU production dashboard
- [ ] Isi Payment Notification URL untuk semua channel di DOKU production dashboard
- [ ] Hubungi DOKU untuk aktivasi Akulaku Aggregator di akun production
- [ ] Setelah Akulaku aktif: hapus `comingSoon: true` dari `pl_akulaku` di POSPage
- [ ] Update `redirectUrl` di edge function dari domain Replit ke domain production

---

## 10. File-file Kunci

```
src/pages/admin/transaksi/POSPage.tsx          ← DOKU_METHODS array, UI cards, validasi
src/pages/admin/transaksi/TransaksiDetailPage.tsx ← Status polling doku-check-status
supabase/functions/doku-create-checkout/index.ts  ← Main checkout creator
supabase/migrations/20260330063717_add_doku_fields.sql ← kolom doku_* di tabel transaksi
```
