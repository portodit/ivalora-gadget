# DOKU Payment Gateway — Konfigurasi & Brief Teknis

> Terakhir diperbarui: 10 April 2026

---

## 1. Informasi Akun DOKU

| Key | Value |
|---|---|
| **Client ID** | `BRN-0280-1773465420213` |
| **Mode** | **Production** (`DOKU_ENV=production`) |
| **Base URL** | `https://api.doku.com` |
| **Dashboard** | https://dashboard.doku.com |

### Supabase Edge Function Secrets (production)

| Secret | Keterangan |
|---|---|
| `DOKU_ENV` | `production` |
| `DOKU_PROD_CLIENT_ID` | Client ID production |
| `DOKU_PROD_SECRET_KEY` | Secret Key production |
| `DOKU_PROD_PRIVATE_KEY` | RSA Private Key (PEM, untuk SNAP signature) |
| `DOKU_CLIENT_ID` | Client ID sandbox (fallback) |
| `DOKU_SECRET_KEY` | Secret Key sandbox (fallback) |
| `DOKU_PRIVATE_KEY` | RSA Private Key sandbox |

---

## 2. Arsitektur Payment Flow

### 2.1 Dua Jalur API

| Jalur | Dipakai Untuk | Endpoint |
|---|---|---|
| **SNAP Direct VA (H2H)** | Virtual Account (per bank) | `/virtual-accounts/bi-snap-va/v1.1/transfer-va/create-va` |
| **Checkout API (Classic)** | E-Wallet, PayLater, QRIS, CC, O2O, + fallback VA | `/checkout/v1/payment` |

### 2.2 Logika Routing

```
User pilih metode →
├─ Single VA bank? → Coba SNAP Direct VA (DGPC mode)
│  ├─ SNAP berhasil → Return VA number langsung (no redirect)
│  └─ SNAP gagal (4032701 / disabled) → Fallback ke Checkout API
├─ E-Wallet / PayLater / QRIS / CC / O2O → Checkout API langsung
└─ Multi-channel / semua → Checkout API (tampil halaman pilih)
```

### 2.3 Flow Transaksi

```
1. POS buat transaksi di DB (status: pending, stock: reserved)
2. Panggil edge function `doku-create-checkout`
3. Edge function → DOKU API → return payment_url atau VA number
4. Customer bayar
5. DOKU kirim callback ke `doku-callback`
6. Callback update status transaksi → paid, stock → sold
7. Jika dibatalkan → `doku-void-checkout` → cancel + guard callback
```

---

## 3. Edge Functions

Semua edge function ada di `supabase/functions/` dan di-deploy dengan:
```bash
cd artifacts/ivalora-gadget
npx supabase functions deploy <nama-function> --no-verify-jwt
```

### 3.1 `doku-create-checkout`

**Tugas:** Buat pembayaran baru (SNAP VA atau Checkout).

**Input (POST body):**
```json
{
  "transactionCode": "TRX-20260410-1234",
  "transactionId": "uuid",
  "total": 5000000,
  "customerName": "Budi",
  "customerEmail": "budi@email.com",
  "customerPhone": "08123456789",
  "items": [{ "label": "iPhone 15", "price": 5000000 }],
  "paymentMethodTypes": ["VIRTUAL_ACCOUNT_BNI"],
  "isPayLater": false,
  "customerAddress": "Jl. Contoh 123",
  "customerCity": "Surabaya",
  "customerState": "Jawa Timur",
  "customerPostcode": "60000"
}
```

**PayLater khusus:**
- `isPayLater: true` wajib disertakan
- `customerAddress`, `customerCity`, `customerState`, `customerPostcode` wajib
- `customerEmail` wajib
- Line items otomatis ditambahi `sku` dan `category`

**Output:**
```json
{
  "success": true,
  "data": {
    "payment_url": "https://checkout.doku.com/...",
    "token_id": "...",
    "expired_date": "20260410150007",
    "invoice_number": "TRX-20260410-1234",
    "va_number": "98829172xxxxxxxx"
  }
}
```

### 3.2 `doku-callback`

**Tugas:** Terima notifikasi pembayaran dari DOKU.

- URL: `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback`
- Verifikasi signature HMAC-SHA256
- Update transaksi → `paid`
- Update stock → `sold`
- Guard: tolak callback jika transaksi sudah `cancelled`

### 3.3 `doku-void-checkout`

**Tugas:** Batalkan VA / transaksi.

- SNAP delete-va (best effort, non-fatal jika gagal)
- Update transaksi → `cancelled`
- Restore stock → `available`
- Classic Checkout: VA expire otomatis ~3 jam

### 3.4 `doku-check-order`

**Tugas:** Cek status pembayaran manual (polling).

---

## 4. Tabel `doku_payment_channels`

Tabel sentral untuk konfigurasi kanal DOKU. Dikelola via admin panel **Kanal Pembayaran > tab DOKU Gateway**.

### Schema

| Column | Type | Keterangan |
|---|---|---|
| `id` | uuid | Primary key |
| `channel_key` | text | Key unik (e.g. `va_bni`, `ew_dana`, `pl_akulaku`) |
| `doku_method` | text | Method DOKU API (e.g. `VIRTUAL_ACCOUNT_BNI`) |
| `display_name` | text | Nama pendek (e.g. `BNI`) |
| `full_name` | text | Nama lengkap |
| `section` | text | Kategori: `va`, `ewallet`, `paylater`, `other` |
| `is_enabled` | boolean | Toggle aktif/nonaktif |
| `partner_service_id` | text | PSI untuk SNAP VA (8 char, bisa ada leading space) |
| `snap_supported` | boolean | Apakah support SNAP Direct VA |
| `fee_label` | text | Label biaya (opsional) |
| `logo_url` | text | URL logo (opsional) |
| `sort_order` | integer | Urutan tampil |
| `notes` | text | Catatan internal |

### Bagaimana Edge Function membacanya

1. `doku-create-checkout` fetch PSI dari tabel ini berdasarkan `doku_method`
2. Jika `is_enabled = false` → skip SNAP, fallback ke Checkout
3. `doku-void-checkout` juga baca PSI dari sini untuk delete-va

### Status Kanal Saat Ini (April 2026)

**Aktif:**
- VA: BNI, BRI, BSI, Permata, CIMB, Danamon, BTN, Maybank, BNC, Sinarmas, BJB, BSS, DOKU
- E-Wallet: OVO, DANA, ShopeePay, LinkAja, DOKU Wallet
- PayLater: Akulaku
- Lainnya: QRIS, Alfamart, Indomaret, Kartu Kredit/Debit

**Nonaktif:**
- VA: BCA (tidak support SNAP), Mandiri (belum ada PSI)
- PayLater: Kredivo, BRI Ceria, Indodana (belum diaktifkan di DOKU)

---

## 5. SNAP H2H Status

| Item | Status |
|---|---|
| SNAP B2B Token | Berfungsi (RSA signature OK) |
| SNAP Create VA | **Belum aktif** — error `4032701` (perlu minta DOKU promotor) |
| Fallback ke Checkout | Berfungsi otomatis saat SNAP gagal |
| Delete VA (void) | Best effort, non-fatal |

### Untuk mengaktifkan SNAP Direct H2H VA:

Hubungi DOKU promotor dengan pesan:

> "Tolong aktifkan fitur SNAP Direct VA H2H (create-va dan delete-va) untuk Client ID BRN-0280-1773465420213. Kami sudah bisa generate B2B token, tapi create-va masih error 4032701. Kami pakai mode DGPC (DOKU Generated Payment Code)."

---

## 6. Konfigurasi DOKU Dashboard

### 6.1 Notification URL (wajib diset per channel)

**URL callback:**
```
https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback
```

Set URL ini di:
- Settings > Checkout > Notification URL
- Paylater Channels > Configure > Payment Notification URL
- Virtual Account Channels > Configure > Payment Notification URL

### 6.2 PayLater — Persyaratan Data Customer

DOKU PayLater (Akulaku, Kredivo, dll) membutuhkan data customer **lengkap**:

| Field | Wajib | Format |
|---|---|---|
| `customer.id` | Ya | Max 50 chars |
| `customer.name` | Ya | Max 255 chars, alphabetic |
| `customer.phone` | Ya | Format `62xxxxxxxxxx` (tanpa +) |
| `customer.email` | Ya | Max 128 chars |
| `customer.address` | Ya | Max 400 chars |
| `customer.city` | Ya | Nama kota |
| `customer.state` | Ya | Nama provinsi |
| `customer.postcode` | Ya | Numeric, max 64 chars |

Line items juga wajib punya:
| Field | Wajib | Keterangan |
|---|---|---|
| `sku` | Ya | SKU produk (default: index) |
| `category` | Ya | Kategori (default: "Gadget") |

---

## 7. POS Flow (Frontend)

### Tab Order di POS:
1. **Keranjang** — pilih produk/unit
2. **Pembayaran** — pilih metode (Online DOKU / Manual)
3. **Pelanggan** — isi data customer

### Logika Form Customer:
- **Non-PayLater:** Nama, No. WA (wajib), Email (opsional)
- **PayLater:** + Email (wajib), Alamat, Kota, Provinsi, Kode Pos

### File Terkait:
- `src/pages/admin/transaksi/POSPage.tsx` — halaman POS utama
- `src/pages/admin/transaksi/KanalPembayaranPage.tsx` — admin setting kanal
- `src/components/admin/DokuChannelSettings.tsx` — komponen DOKU channel toggle

---

## 8. Admin Panel — Kanal Pembayaran

Halaman: `/admin/penjualan/kanal-pembayaran`

### Layout:
- **Tab "DOKU Gateway"** — toggle on/off per kanal, edit PSI, toggle SNAP badge
- **Tab "Manual"** — metode pembayaran manual (transfer bank, tunai, QRIS merchant)

### Fitur DOKU Gateway Tab:
- Expandable per section (VA, E-Wallet, PayLater, Lainnya)
- Toggle enable/disable per kanal (langsung update DB)
- Edit Partner Service ID inline (untuk VA)
- Toggle SNAP support per bank
- Counter aktif/total per section
- Tombol Refresh

---

## 9. Known Issue: Pembatalan Transaksi Checkout DOKU

### Masalah

Saat transaksi dibatalkan dari dashboard Ivalora:
- ✅ Status transaksi di **database Ivalora** berubah ke `cancelled`
- ✅ Stock unit dikembalikan ke `available`
- ❌ **Link Checkout DOKU tetap aktif** — customer masih bisa membuka dan membayar

### Penyebab Teknis

DOKU **tidak menyediakan API untuk membatalkan/menonaktifkan Checkout Link** (Classic Checkout API). Ini adalah keterbatasan dari sisi DOKU, bukan bug di sistem Ivalora.

| Tipe Transaksi | Bisa Dibatalkan via API? | Keterangan |
|---|---|---|
| **SNAP Direct VA (H2H)** | ✅ Ya — `DELETE /transfer-va/delete-va` | VA number langsung dinonaktifkan |
| **Checkout Link** (VA, E-Wallet, PayLater, QRIS, CC) | ❌ **Tidak ada endpoint cancel** | Link tetap aktif sampai expired (~3 jam) |

### Referensi API DOKU

Endpoint yang tersedia di DOKU Checkout API:
- `POST /checkout/v1/payment` — buat pembayaran (ada)
- `GET /orders/v1/status/{invoice_number}` — cek status (ada)
- **Cancel / void checkout** — ❌ **TIDAK ADA**

Dokumentasi DOKU Checkout: https://dashboard.doku.com/docs/docs/jokul/checkout/overview

### Mitigasi Saat Ini

Ivalora menerapkan **Callback Guard** di edge function `doku-callback`:

```
Customer membayar lewat link lama
→ DOKU kirim callback ke Ivalora
→ Edge function cek status transaksi di DB
→ Status = "cancelled"?
→ ✅ Ya → Callback DITOLAK, transaksi TIDAK diupdate ke "paid"
→ ❌ Tidak → Proses normal, update ke "paid"
```

**Artinya:**
- Meskipun link masih bisa dibuka, **pembayaran yang masuk setelah pembatalan akan ditolak** oleh sistem
- Uang customer yang terlanjur masuk **tidak akan ter-record sebagai pembayaran** di Ivalora
- Perlu **proses refund manual** jika customer tetap membayar lewat link yang sudah dibatalkan

### Dampak per Metode Pembayaran

| Metode | Risiko Jika Dibatalkan | Penanganan |
|---|---|---|
| **Virtual Account** | Rendah — VA expire otomatis ±3 jam | Callback guard aktif |
| **E-Wallet (OVO, DANA, dll)** | Rendah — redirect ke app, jarang dibayar setelah cancel | Callback guard aktif |
| **PayLater (Akulaku)** | Sedang — customer bisa approve dari link | Callback guard aktif + refund manual |
| **QRIS** | Rendah — QR code ada di halaman checkout | Callback guard aktif |
| **Kartu Kredit** | Sedang — bisa langsung bayar dari link | Callback guard aktif + refund manual |

### Solusi Ideal (Perlu dari DOKU)

1. **DOKU menyediakan Cancel Checkout API** — endpoint untuk menonaktifkan checkout link
2. **Atau:** Gunakan **SNAP Direct H2H** sepenuhnya (bukan Checkout), karena SNAP punya `delete-va`
   - Saat ini SNAP H2H **belum diaktifkan** untuk Client ID `BRN-0280-1773465420213`
   - Perlu hubungi DOKU promotor untuk aktivasi

### Rekomendasi Aksi

| Prioritas | Aksi | PIC |
|---|---|---|
| 🔴 Tinggi | Hubungi DOKU promotor: tanyakan apakah ada API cancel checkout link | Owner |
| 🔴 Tinggi | Minta aktivasi SNAP Direct VA H2H (agar bisa delete-va) | Owner → DOKU Promotor |
| 🟡 Sedang | Tambahkan warning di POS saat batal: "Link pembayaran masih aktif ±3 jam" | Developer |
| 🟡 Sedang | Buat SOP refund manual jika customer bayar setelah cancel | Owner |
| 🟢 Rendah | Set `payment_due_date` lebih pendek (misal 60 menit bukan 180) | Developer |

### Catatan Komunikasi ke DOKU

Template pesan ke DOKU promotor:

> Selamat pagi,
>
> Kami menggunakan DOKU Checkout API (Client ID: BRN-0280-1773465420213) dan menemui kendala:
>
> 1. **Tidak ada API untuk membatalkan/menonaktifkan Checkout Link** yang sudah dibuat. Apakah ada endpoint cancel checkout yang bisa kami gunakan? Saat ini link tetap aktif sampai expired meskipun dari sisi merchant transaksi sudah dibatalkan.
>
> 2. **SNAP Direct VA H2H (create-va / delete-va)** belum aktif untuk Client ID kami. Error code `4032701` saat create-va. Mohon diaktifkan agar kami bisa menggunakan delete-va untuk pembatalan VA secara langsung.
>
> Terima kasih.

---

## 10. Troubleshooting Umum

| Error | Penyebab | Solusi |
|---|---|---|
| `4032701` | SNAP H2H belum diaktifkan | Hubungi DOKU promotor |
| `PAYMENT CHANNEL IS INACTIVE` | Channel belum aktif di produk Checkout | Aktifkan di DOKU Dashboard / hubungi support |
| `customer.id missing` | PayLater butuh customer.id | Otomatis diisi dari HP/email |
| `customer.city missing` | PayLater butuh alamat lengkap | Form tambahan di POS |
| `line_items[0].sku missing` | PayLater butuh sku di items | Otomatis diisi |
| VA tidak muncul di POS | Channel dinonaktifkan di DB | Aktifkan di Kanal Pembayaran |
| Callback tidak masuk | Notification URL belum diset | Set di DOKU Dashboard |
| Transaksi tetap pending | Callback rejected (cancelled guard) | Normal — transaksi sudah dibatalkan |

---

## 11. Checklist Deploy

- [ ] `DOKU_ENV=production` di Supabase secrets
- [ ] `DOKU_PROD_CLIENT_ID`, `DOKU_PROD_SECRET_KEY`, `DOKU_PROD_PRIVATE_KEY` sudah diset
- [ ] Notification URL sudah diset di DOKU Dashboard
- [ ] `doku-create-checkout` deployed (`--no-verify-jwt`)
- [ ] `doku-callback` deployed (`--no-verify-jwt`)
- [ ] `doku-void-checkout` deployed (`--no-verify-jwt`)
- [ ] `doku-check-order` deployed (`--no-verify-jwt`)
- [ ] Kanal yang tidak dipakai dinonaktifkan di `doku_payment_channels`
- [ ] PSI per bank sudah diisi (untuk SNAP VA)
- [ ] Test pembayaran VA, E-Wallet, PayLater berhasil
