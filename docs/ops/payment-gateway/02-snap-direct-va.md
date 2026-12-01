# 02 — SNAP Direct VA

> Dokumentasi API: https://developers.doku.com/accept-payments/direct-api/snap/integration-guide/virtual-account

---

## Cara Kerja

```
1. Merchant generate customerNo (unik per transaksi, 12 digit)
2. virtualAccountNo = partnerServiceId (8 char) + customerNo (12 char)
3. POST /virtual-account/v2.0/payment-code → DOKU register VA
4. Simpan va_number + customerNo|channel ke DB
5. Customer transfer ke va_number
6. DOKU → webhook ke /functions/v1/doku-callback
7. Sistem update status ke "paid"
```

---

## Tipe SNAP: MGPC (Merchant Generated Payment Code)

Sistem Ivalora menggunakan **MGPC** — VA number di-generate oleh merchant (kita).

**Format VA Number:**
```
partnerServiceId (8 char) + customerNo (12 char) = virtualAccountNo (20 char)
Contoh BNI: "98829172" + "517089831234" = "9882917251708983234"
```

**customerNo formula (di `doku-create-checkout`):**
```typescript
const ts = Date.now().toString();          // epoch ms
const rand = Math.floor(Math.random() * 999).toString().padStart(3, "0");
const customerNo = (ts.slice(-9) + rand).slice(0, 12);
```

---

## Partner Service IDs (Production)

Setiap bank punya `partnerServiceId` berbeda di production:

| Channel | Partner Service ID | Bank |
|---------|-------------------|------|
| `VIRTUAL_ACCOUNT_BNI` | `98829172` | Bank Negara Indonesia |
| `VIRTUAL_ACCOUNT_BNC` | `90341537` | BNC/Neo Bank |
| `VIRTUAL_ACCOUNT_BANK_SYARIAH_MANDIRI` | `    6059` | BSI |
| `VIRTUAL_ACCOUNT_BANK_DANAMON` | `    8922` | Danamon |
| `VIRTUAL_ACCOUNT_SINARMAS` | `    8890` | Sinarmas |
| `VIRTUAL_ACCOUNT_BTN` | `   95962` | BTN |
| `VIRTUAL_ACCOUNT_BJB` | `   12000` | BJB |
| `VIRTUAL_ACCOUNT_BANK_CIMB` | `    1899` | CIMB |
| `VIRTUAL_ACCOUNT_BSS` | `   92400` | BSS |
| Lainnya (BCA, Mandiri, BRI, dll) | `DOKU_PARTNER_SERVICE_ID` env | - |

> **PENTING:** Untuk bank yang tidak ada di tabel di atas (BCA, Mandiri, BRI, Permata), nilai `partnerServiceId` diambil dari env var `DOKU_PARTNER_SERVICE_ID`. Pastikan nilai ini benar di production!

---

## Endpoint SNAP

### Create VA (POST)
```
Sandbox:    POST https://api-sandbox.doku.com/virtual-account/v2.0/payment-code
Production: POST https://api.doku.com/virtual-account/v2.0/payment-code
```

**Required Headers:**
```
Authorization: Bearer {access_token}
X-TIMESTAMP: {ISO8601+07:00}
X-SIGNATURE: {HMAC-SHA512}
X-PARTNER-ID: {DOKU_CLIENT_ID}
X-REQUEST-ID: {UUID unik per request}
X-EXTERNAL-ID: {transactionCode tanpa special chars, max 36}
CHANNEL-ID: PC
Content-Type: application/json
```

**Body:**
```json
{
  "partnerServiceId": "98829172",
  "customerNo": "517089831234",
  "virtualAccountNo": "98829172517089831234",
  "virtualAccountName": "Nama Customer",
  "virtualAccountEmail": "email@example.com",
  "virtualAccountPhone": "081234567890",
  "trxId": "TRX-20260409-8426",
  "totalAmount": { "value": "1000000.00", "currency": "IDR" },
  "expiredDate": "2026-04-09T21:00:00+07:00",
  "additionalInfo": {
    "channel": "VIRTUAL_ACCOUNT_BNI",
    "notificationUrl": "https://{supabase}/functions/v1/doku-callback",
    "virtualAccountConfig": { "reusableStatus": false }
  }
}
```

**Response sukses (responseCode: 2002600):**
```json
{
  "responseCode": "2002600",
  "responseMessage": "Successful",
  "virtualAccountNo": "98829172517089831234",
  "expiredDate": "2026-04-09T21:00:00+07:00"
}
```

---

### Delete VA / Void (DELETE)
```
Sandbox:    DELETE https://api-sandbox.doku.com/virtual-account/v2.0/delete-payment-code
Production: DELETE https://api.doku.com/virtual-account/v2.0/delete-payment-code
```

> Lihat `06-cancel-dan-void.md` untuk detail.

---

### Inquiry VA Status (POST)
```
Sandbox:    POST https://api-sandbox.doku.com/virtual-account/v2.0/inquiry-payment-code
Production: POST https://api.doku.com/virtual-account/v2.0/inquiry-payment-code
```

---

## SNAP Authentication (2 tahap)

### Tahap 1: Get B2B Access Token
```
POST {baseUrl}/authorization/v1/access-token/b2b
```

**Headers:**
```
X-CLIENT-KEY: {DOKU_CLIENT_ID}
X-TIMESTAMP: {ISO8601+07:00}
X-SIGNATURE: RSA-SHA256({clientId}|{timestamp}, privateKey)
Content-Type: application/json
```

**Body:** `{ "grantType": "client_credentials" }`

**Response:** `{ "accessToken": "..." }`

### Tahap 2: HMAC-SHA512 Signature per Request
```
StringToSign = {METHOD}:{path}:{accessToken}:{SHA256(body).toLowerCase()}:{timestamp}
Signature    = Base64(HMAC-SHA512(StringToSign, secretKey))
```

---

## Channel Mapping (function `toSnapChannel`)

| Input (`paymentMethodTypes[0]`) | SNAP Channel |
|--------------------------------|--------------|
| Mengandung "bca" | `VIRTUAL_ACCOUNT_BCA` |
| Mengandung "bni" | `VIRTUAL_ACCOUNT_BNI` |
| Mengandung "mandiri" | `VIRTUAL_ACCOUNT_BANK_MANDIRI` |
| Mengandung "bri" | `VIRTUAL_ACCOUNT_BRI` |
| Mengandung "bsi" atau "syariah" | `VIRTUAL_ACCOUNT_BANK_SYARIAH_MANDIRI` |
| Mengandung "permata" | `VIRTUAL_ACCOUNT_BANK_PERMATA` |
| Tidak dikenali | `VIRTUAL_ACCOUNT_DOKU` → fallback ke Checkout |

---

## Error Codes Umum SNAP VA

| HTTP | responseCode | Arti |
|------|-------------|------|
| 200 | 2002600 | Sukses |
| 400 | 4002601 | Invalid field format |
| 403 | 4032601 | Token tidak valid / expired |
| 404 | 4042601 | VA tidak ditemukan (saat inquiry/void) |
| 409 | 4092601 | Duplicate trxId |
| 500 | 5002601 | Internal DOKU error |
