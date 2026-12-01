# 03 — Konfigurasi DOKU Production (Setup Brief)

> Brief ini menjelaskan langkah-langkah lengkap untuk mengaktifkan DOKU production
> di Supabase edge functions project Ivalora Gadget.

---

## Yang Dibutuhkan dari DOKU Dashboard

Buka: **https://app.doku.com → My Account → API Keys**

Kamu butuh 3 hal:

### 1. Client ID
Format: `BRN-xxxx-xxxxxxxxxxxxx`
→ Akan jadi `DOKU_PROD_CLIENT_ID` di Supabase

### 2. Secret Key
Format: `SK-xxxxxxxxxxxxxxxxxxx`
→ Akan jadi `DOKU_PROD_SECRET_KEY` di Supabase

### 3. RSA Private Key (PALING PENTING untuk SNAP)
Ini adalah file PEM yang kamu generate sendiri saat setup SNAP.
Format isi file:
```
-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASC...
(banyak baris)
...
-----END PRIVATE KEY-----
```
→ Akan jadi `DOKU_PROD_PRIVATE_KEY` di Supabase

> **Jika private key hilang/tidak ditemukan:** Perlu generate ulang dan upload public key
> baru ke DOKU dashboard. Lihat bagian "Generate RSA Key Pair" di bawah.

---

## Langkah Set Secrets di Supabase

### Via Supabase Dashboard (paling mudah)

1. Buka: https://supabase.com/dashboard/project/mreqldvlkkedcgyxcaon/settings/functions
2. Scroll ke bagian **"Edge Function Secrets"**
3. Tambahkan satu per satu:

| Secret Name | Nilai |
|------------|-------|
| `DOKU_ENV` | `production` ✅ (sudah di-set) |
| `DOKU_PROD_CLIENT_ID` | Client ID dari DOKU (`BRN-...`) |
| `DOKU_PROD_SECRET_KEY` | Secret key dari DOKU (`SK-...`) |
| `DOKU_PROD_PRIVATE_KEY` | Isi file private key PEM (lengkap dengan header/footer) |

### Via CLI (dari Replit)

```bash
cd artifacts/ivalora-gadget

npx supabase secrets set DOKU_PROD_CLIENT_ID=BRN-xxxx-... \
  --project-ref mreqldvlkkedcgyxcaon

npx supabase secrets set DOKU_PROD_SECRET_KEY=SK-xxx... \
  --project-ref mreqldvlkkedcgyxcaon
```

Untuk private key (karena multi-line), lebih mudah via dashboard dengan paste langsung.

---

## Jika Private Key Belum Ada / Hilang

Generate RSA key pair baru:

```bash
# Di terminal lokal (bukan Replit)
openssl genpkey -algorithm RSA -out doku-private.pem -pkeyopt rsa_keygen_bits:2048
openssl rsa -pubout -in doku-private.pem -out doku-public.pem
```

Setelah generate:
1. Buka `doku-public.pem` → copy isinya
2. Di DOKU dashboard → **Merchant Public Key → Edit** → paste public key baru → Simpan
3. Buka `doku-private.pem` → copy semua isinya termasuk header/footer
4. Set sebagai `DOKU_PROD_PRIVATE_KEY` di Supabase

---

## Verifikasi Setelah Setup

Setelah semua secrets di-set, coba buat transaksi baru dengan metode bank VA (BCA, BNI, dll).

**Jika berhasil:** VA number muncul langsung di halaman detail transaksi
**Jika gagal:** Cek error message — kemungkinan credential salah atau SNAP belum aktif di merchant

### Cek logs DOKU di Supabase:
https://supabase.com/dashboard/project/mreqldvlkkedcgyxcaon/functions/doku-create-checkout/details

---

## Status Konfigurasi Saat Ini

| Item | Status |
|------|--------|
| `DOKU_ENV=production` | ✅ Di-set 2026-04-09 |
| `DOKU_PROD_CLIENT_ID` | ✅ Sudah ada |
| `DOKU_PROD_SECRET_KEY` | ✅ Sudah ada |
| `DOKU_PROD_PRIVATE_KEY` | ✅ Sudah ada |
| `DOKU_PRIVATE_KEY` (sandbox fallback) | ✅ Sudah ada |
| `DOKU_SECRET_KEY` (sandbox fallback) | ✅ Sudah ada |
| Edge function di-deploy | ✅ Semua 4 function sudah di-deploy |

> **Catatan:** Semua credential ditemukan sudah terkonfigurasi sejak setup awal (Replit).
> Private key RSA (`DOKU_PROD_PRIVATE_KEY`) sudah tersimpan — pasangannya (public key)
> terlihat sebagai "Merchant Public Key" di DOKU dashboard.

---

## Mapping Kredensial DOKU ke Kode

Di `doku-create-checkout/index.ts`, credential dipakai begini:

```typescript
// isProd = true saat DOKU_ENV=production
const DOKU_CLIENT_ID = isProd
  ? (Deno.env.get("DOKU_PROD_CLIENT_ID") ?? Deno.env.get("DOKU_CLIENT_ID") ?? "")
  : (Deno.env.get("DOKU_CLIENT_ID") ?? "");
```

Artinya: kalau `DOKU_PROD_*` tidak ada, fallback ke `DOKU_*` (nilai sandbox).
Sebaiknya set nilai production di `DOKU_PROD_*` agar tidak bercampur dengan sandbox.
