# 05 — Partner Service ID (PSI) per Bank

> Sumber data: DOKU Dashboard → Accept Payments → (klik Configure tiap bank)
> Semua bank di akun ini menggunakan **DGPC** (DOKU Generated Payment Code)

---

## Apa Itu Partner Service ID?

**Partner Service ID (PSI)** adalah kode unik 8-karakter yang DOKU berikan ke setiap merchant untuk setiap bank. PSI ini adalah "awalan" dari nomor Virtual Account yang akan dilihat customer.

**Format VA Number:**
```
VA Number = Partner Service ID (8 char) + Customer No (DOKU-generated)
Contoh BNI: "98829172" + "300008426XXX" = "98829172300008426XXX"
```

---

## Mengapa PSI Penting?

Tanpa PSI yang benar, permintaan SNAP VA ke DOKU akan **gagal** karena:
1. DOKU tidak bisa mengidentifikasi bank tujuan
2. VA number yang dibuat tidak valid untuk bank tersebut
3. Sistem jatuh ke fallback Checkout (VA tidak bisa di-cancel)

Dengan PSI benar → SNAP berhasil → VA bisa di-void saat transaksi dibatalkan.

---

## Daftar PSI per Bank (Production)

| Bank | SNAP Channel | Partner Service ID | Prefix CustomerNo | Mode |
|------|-------------|-------------------|------------------|------|
| Bank Syariah Indonesia | `VIRTUAL_ACCOUNT_BANK_SYARIAH_MANDIRI` | `6059` | 9 | DGPC |
| Bank Negara Indonesia | `VIRTUAL_ACCOUNT_BNI` | `98829172` | 3 | DGPC |
| Bank CIMB Niaga | `VIRTUAL_ACCOUNT_BANK_CIMB` | `1899` | 9 | DGPC |
| Bank Sahabat Sampoerna | `VIRTUAL_ACCOUNT_BSS` | `92400` | 0 | DGPC |
| Bank Neo Commerce | `VIRTUAL_ACCOUNT_BNC` | `90341537` | 0 | DGPC |
| Bank Danamon | `VIRTUAL_ACCOUNT_BANK_DANAMON` | `8922` | 9 | DGPC |
| Bank Sinarmas | `VIRTUAL_ACCOUNT_SINARMAS` | `8890` | 1 | DGPC |
| Bank Rakyat Indonesia | `VIRTUAL_ACCOUNT_BRI` | `13925` | 0 | DGPC |
| Bank Tabungan Negara | `VIRTUAL_ACCOUNT_BTN` | `95962` | 6 | DGPC |
| Bank BJB | `VIRTUAL_ACCOUNT_BJB` | `12000` | 0 | DGPC |
| Bank Permata | `VIRTUAL_ACCOUNT_BANK_PERMATA` | `8965` | 9 | DGPC |
| BCA | `VIRTUAL_ACCOUNT_BCA` | ❌ Belum ada | - | Belum aktif |
| Mandiri | `VIRTUAL_ACCOUNT_BANK_MANDIRI` | ❌ Belum ada | - | Belum aktif |
| Maybank | `VIRTUAL_ACCOUNT_MAYBANK` | ❌ Belum ada | - | Perlu cek |

> **BCA dan Mandiri**: Belum dikonfigurasi di DOKU dashboard → transaksi jatuh ke Checkout Link.
> Untuk mengaktifkan: klik "Configure" di DOKU dashboard untuk masing-masing bank.

---

## Mode DGPC vs MGPC

| | DGPC (DOKU Generated) | MGPC (Merchant Generated) |
|--|----------------------|--------------------------|
| Yang generate VA | DOKU | Merchant |
| Perlu kirim customerNo | ❌ Tidak | ✅ Ya |
| Prefix customerNo | Dihandle DOKU | Merchant harus patuhi prefix |
| Semua bank di akun ini | ✅ DGPC | - |

**Konsekuensi di kode:** Request body SNAP tidak perlu `customerNo` dan `virtualAccountNo`.
DOKU akan return `virtualAccountNo` di response (inilah yang disimpan ke DB).

---

## Implementasi di Kode

**File:** `supabase/functions/doku-create-checkout/index.ts`

```typescript
// Tabel PSI hard-coded untuk production
const PROD_PARTNER_SERVICE_IDS: Record<string, string> = {
  "VIRTUAL_ACCOUNT_BNI":                  "98829172",
  "VIRTUAL_ACCOUNT_BRI":                  "   13925",  // ← ditambahkan
  "VIRTUAL_ACCOUNT_BANK_PERMATA":         "    8965",  // ← ditambahkan
  // ... dll
};

// DGPC: tidak perlu customerNo, DOKU yang generate
const reqBody = {
  partnerServiceId,
  virtualAccountName: customerName,
  trxId: transactionCode,
  totalAmount: { value: amount, currency: "IDR" },
  expiredDate: expiredDateStr,
  additionalInfo: { channel, notificationUrl },
};
```

---

## Void / Cancel VA

Untuk void (DELETE payment code), DOKU membutuhkan:
- `partnerServiceId` (dari tabel PSI di atas)
- `customerNo` (diekstrak dari VA number yang tersimpan di DB)
- `virtualAccountNo` (langsung dari `doku_va_number` di DB)

**Ekstraksi customerNo:**
```
VA Number = "98829172300008426"
PSI = "98829172" (BNI)
customerNo = VA.slice(PSI.trim().length) = "300008426"
```

---

## Mitigasi Risiko

| Risiko | Kondisi | Mitigasi |
|--------|---------|---------|
| PSI tidak ada di tabel | Bank baru atau belum dikonfigurasi | Fallback ke `DOKU_PARTNER_SERVICE_ID` env var → jika kosong, SNAP gagal → Checkout |
| SNAP gagal (env non-production) | Sandbox / kredensial salah | Fallback ke Checkout (transaksi tetap bisa dibuat) |
| SNAP gagal (production) | PSI salah, bank tidak aktif | Fallback ke Checkout + log peringatan |
| VA tidak bisa di-cancel | Transaksi via Checkout (bukan SNAP) | VA expire natural; callback guard abaikan pembayaran setelah cancel |
| BCA/Mandiri tidak bisa SNAP | PSI belum dikonfigurasi | Tambahkan PSI ke tabel setelah dapat data dari DOKU Configure |

---

## Cara Menambahkan Bank Baru

Saat ada bank baru yang ingin diaktifkan SNAP-nya:

1. Buka DOKU Dashboard → Accept Payments → klik **Configure** di bank yang diinginkan
2. Catat nilai **Partner Service ID** dan **Prefix Customer No**
3. Tambahkan ke tabel `PROD_PARTNER_SERVICE_IDS` di `doku-create-checkout/index.ts`
4. Tambahkan juga ke tabel yang sama di `doku-void-checkout/index.ts`
5. Deploy ulang kedua fungsi:
   ```bash
   npx supabase functions deploy doku-create-checkout --project-ref mreqldvlkkedcgyxcaon --no-verify-jwt
   npx supabase functions deploy doku-void-checkout --project-ref mreqldvlkkedcgyxcaon --no-verify-jwt
   ```
