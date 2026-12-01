# 04 — Edge Functions DOKU

> Semua function di-deploy dengan flag `--no-verify-jwt` ke project `mreqldvlkkedcgyxcaon`
> Deploy command: `npx supabase functions deploy {nama} --project-ref mreqldvlkkedcgyxcaon --no-verify-jwt`

---

## `doku-create-checkout`

**Trigger:** Dipanggil oleh POS saat membuat transaksi baru dengan metode DOKU

**Input:**
```json
{
  "transactionCode": "TRX-20260409-8426",
  "transactionId": "uuid-transaksi",
  "total": 1000000,
  "customerName": "Budi Santoso",
  "customerEmail": "budi@email.com",
  "customerPhone": "081234567890",
  "items": [{ "label": "iPhone 15 128GB", "price": 1000000 }],
  "paymentMethodTypes": ["DOKU - DOKU – Bank Negara Indonesia (BNI)"]
}
```

**Logic:**
1. Jika `paymentMethodTypes` = 1 item dan berupa bank VA → **SNAP Direct VA** (no fallback)
2. Jika e-wallet, multi-channel, atau channel tidak dikenali → **Checkout API**

**Output (SNAP sukses):**
```json
{
  "success": true,
  "data": {
    "payment_url": null,
    "va_number": "98829172517089831234",
    "token_id": null,
    "expired_date": "2026-04-09T21:00:00+07:00",
    "invoice_number": "TRX-20260409-8426"
  }
}
```

**Output (Checkout sukses):**
```json
{
  "success": true,
  "data": {
    "payment_url": "https://checkout.doku.com/checkout-link-v2/...",
    "va_number": null,
    "token_id": "abc123...",
    "expired_date": "20260409215518",
    "invoice_number": "TRX-20260409-8426"
  }
}
```

**DB yang diupdate:** `transactions.doku_va_number`, `doku_payment_url`, `doku_token_id`, `doku_expired_date`

---

## `doku-callback`

**Trigger:** Webhook dari DOKU saat pembayaran berhasil/gagal

**URL:** `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback`

**Guard:** Jika status transaksi sudah `cancelled`, `failed`, atau `completed` → **abaikan** (return 200 tapi tidak update DB)

**Logic sukses:**
1. Verifikasi signature DOKU
2. Cari transaksi berdasarkan `invoice_number`
3. Update `status = "paid"`, `confirmed_at = now()`
4. Update `stock_units`: `reserved` → `sold`

**Format Callback SNAP (dari DOKU):**
```json
{
  "originalPartnerReferenceNo": "TRX-20260409-8426",
  "transactionStatusCode": "00",
  "paidTime": "2026-04-09T18:30:00+07:00",
  "additionalInfo": { "channel": "VIRTUAL_ACCOUNT_BNI" }
}
```

---

## `doku-check-order`

**Trigger:** Admin klik "Cek Status Pembayaran" di TransaksiDetailPage, atau polling otomatis setiap 10 detik

**Input:**
```json
{
  "invoiceNumber": "TRX-20260409-8426",
  "transactionId": "uuid-transaksi"
}
```

**Logic branching:**
- Transaksi punya `doku_va_number` DAN tidak punya `doku_payment_url` → **SNAP Inquiry**
- Transaksi punya `doku_payment_url` → **Classic Order Status** (`GET /orders/v1/status/{invoice}`)

**Output:**
```json
{
  "success": true,
  "isPaid": false,
  "status": "PENDING",
  "va_number": "98829172517089831234"
}
```

**Efek samping jika VA number ditemukan:** otomatis update `doku_va_number` di DB

**Bug fix (2026-04-09):** Ekstraksi VA number dari Classic response ditambahkan path `json.virtual_account_info.virtual_account_number` yang sebelumnya tidak ada.

---

## `doku-void-checkout`

**Trigger:** Admin membatalkan transaksi di dashboard

**Input:**
```json
{
  "invoice_number": "TRX-20260409-8426",
  "transaction_id": "uuid-transaksi"
}
```

**Logic branching:**
- Transaksi punya `doku_payment_url` (Checkout) → **Return sukses tanpa API call** (DOKU tidak punya cancel endpoint untuk Checkout)
- Transaksi punya `doku_va_number` DAN `doku_token_id` format `customerNo|channel` → **SNAP Delete Payment Code**
- Tidak ada data → skip

**SNAP Delete endpoint:**
```
DELETE {baseUrl}/virtual-account/v2.0/delete-payment-code
Body: { partnerServiceId, customerNo, virtualAccountNo, trxId, additionalInfo: { channel } }
```

**PENTING:** Setelah void function dipanggil, sistem tetap lanjut update status di DB ke `cancelled` meskipun void DOKU gagal.

---

## Deployment Checklist

Setiap kali ada perubahan di salah satu function, jalankan:

```bash
cd artifacts/ivalora-gadget
npx supabase functions deploy doku-create-checkout --project-ref mreqldvlkkedcgyxcaon --no-verify-jwt
npx supabase functions deploy doku-callback --project-ref mreqldvlkkedcgyxcaon --no-verify-jwt
npx supabase functions deploy doku-check-order --project-ref mreqldvlkkedcgyxcaon --no-verify-jwt
npx supabase functions deploy doku-void-checkout --project-ref mreqldvlkkedcgyxcaon --no-verify-jwt
```
