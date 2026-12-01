# 07 — Environment Variables & Secrets DOKU

> Semua secrets di-set via Supabase CLI atau dashboard Supabase:
> **Project Settings → Edge Functions**
> URL: https://supabase.com/dashboard/project/mreqldvlkkedcgyxcaon/settings/functions

---

## Daftar Lengkap Secrets

### Mode Selector

| Secret | Nilai | Keterangan |
|--------|-------|-----------|
| `DOKU_ENV` | `production` atau `sandbox` | Menentukan endpoint dan credential mana yang dipakai |

> **Status saat ini:** `DOKU_ENV=production` (di-set 2026-04-09)

---

### Credential Sandbox

Dipakai saat `DOKU_ENV` bukan `production`.

| Secret | Isi |
|--------|-----|
| `DOKU_CLIENT_ID` | Client ID merchant test dari DOKU sandbox dashboard |
| `DOKU_SECRET_KEY` | Secret key sandbox (`SK-...`) |
| `DOKU_PRIVATE_KEY` | RSA private key yang pasangannya (public key) sudah di-upload ke DOKU sandbox |
| `DOKU_PARTNER_SERVICE_ID` | Partner Service ID untuk bank yang tidak ada di tabel hard-coded (opsional, sandbox) |

---

### Credential Production

Dipakai saat `DOKU_ENV=production`. Jika `DOKU_PROD_*` tidak ada, fallback ke `DOKU_*`.

| Secret | Isi |
|--------|-----|
| `DOKU_PROD_CLIENT_ID` | Client ID production dari DOKU dashboard |
| `DOKU_PROD_SECRET_KEY` | Secret key production (`SK-...`) |
| `DOKU_PROD_PRIVATE_KEY` | RSA private key production (pasangan dari Merchant Public Key di DOKU) |

---

## Cara Baca dari DOKU Dashboard

Buka: **https://app.doku.com** → My Account → API Keys

| Field di DOKU Dashboard | Nama Secret di Supabase |
|------------------------|------------------------|
| **Client ID** (format `BRN-xxxx-...`) | `DOKU_PROD_CLIENT_ID` |
| **Secret Key** (format `SK-...`) | `DOKU_PROD_SECRET_KEY` |
| **Merchant Public Key** (PEM `-----BEGIN PUBLIC KEY-----`) | ❌ Tidak dipakai langsung — ini adalah pasangan dari private key |
| **Private Key** (RSA, format `-----BEGIN PRIVATE KEY-----`) | `DOKU_PROD_PRIVATE_KEY` ← **INI yang dibutuhkan** |
| **DOKU Public Key** (PEM) | Dipakai untuk verifikasi signature callback (opsional, hardcode di `doku-callback`) |

> **Catatan:** Private key **tidak ditampilkan** di DOKU dashboard — hanya public key-nya yang di-upload ke sana.
> Private key adalah file PEM yang di-generate sendiri saat pertama kali setup SNAP, biasanya disimpan lokal.

---

## Cara Set via CLI (dari folder `artifacts/ivalora-gadget`)

```bash
# Set satu per satu
npx supabase secrets set DOKU_ENV=production --project-ref mreqldvlkkedcgyxcaon
npx supabase secrets set DOKU_PROD_CLIENT_ID=BRN-xxxx-... --project-ref mreqldvlkkedcgyxcaon
npx supabase secrets set DOKU_PROD_SECRET_KEY=SK-xxx... --project-ref mreqldvlkkedcgyxcaon

# Untuk private key multi-line (dari file .pem)
PRIVATE_KEY=$(cat doku-private.pem | tr '\n' '|')
npx supabase secrets set "DOKU_PROD_PRIVATE_KEY=$PRIVATE_KEY" --project-ref mreqldvlkkedcgyxcaon
```

> **PENTING:** Newline di private key PEM harus tetap ada. Kalau di-set via dashboard Supabase, paste langsung isi file `.pem` termasuk header/footer `-----BEGIN/END PRIVATE KEY-----`.

---

## Cara Generate RSA Key Pair (jika belum ada)

Jika private key hilang, perlu generate ulang dan upload public key baru ke DOKU:

```bash
# Generate private key
openssl genpkey -algorithm RSA -out doku-private.pem -pkeyopt rsa_keygen_bits:2048

# Extract public key (untuk di-upload ke DOKU dashboard)
openssl rsa -pubout -in doku-private.pem -out doku-public.pem

cat doku-public.pem   # Copy isi ini → paste ke DOKU dashboard → Merchant Public Key
cat doku-private.pem  # Simpan aman → set sebagai DOKU_PROD_PRIVATE_KEY di Supabase
```

---

## Checklist Sebelum Go-Live

- [ ] `DOKU_ENV` = `production`
- [ ] `DOKU_PROD_CLIENT_ID` tersedia dan benar
- [ ] `DOKU_PROD_SECRET_KEY` tersedia dan benar
- [ ] `DOKU_PROD_PRIVATE_KEY` tersedia (format PEM lengkap dengan header/footer)
- [ ] Merchant Public Key sudah di-upload ke DOKU dashboard production
- [ ] `DOKU_PARTNER_SERVICE_ID` di-set jika ada bank yang tidak ada di tabel hard-coded
- [ ] Semua 4 edge function sudah di-deploy ulang setelah secrets diperbarui
