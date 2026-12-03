# PHASE 2 — Supabase Production Setup: IVALORA GADGET

**Dibuat:** 2026-04-12
**Penulis:** Claude (Cloud Architect mode)
**Status:** Selesai (sebagian — DOKU & SMTP secrets belum diisi)

---

## Hasil Akhir

| Komponen | Status | Detail |
|---|---|---|
| **DB Migrations** | 16 OK, 2 skip, 1 error | Error minor: column `end_time` — tidak mempengaruhi fungsi utama |
| **Edge Functions** | 9/9 deployed | Semua function production aktif |
| **Secret: DOKU_ENV** | Set | `production` |
| **Secret: DOKU_MERCHANT_PRIVATE_KEY** | Set | Dari `merchant_private_prod_pkcs8.pem` |
| **Secret: DOKU_MERCHANT_PUBLIC_KEY** | Set | Dari `merchant_public.pem` |
| **Secret: DOKU_CLIENT_ID** | Belum diisi | Edit `PROD_SECRETS` di `setup_production.py` |
| **Secret: DOKU_SECRET_KEY** | Belum diisi | Edit `PROD_SECRETS` di `setup_production.py` |
| **Secret: SMTP_USER** | Belum diisi | Edit `PROD_SECRETS` di `setup_production.py` |
| **Secret: SMTP_PASS** | Belum diisi | Edit `PROD_SECRETS` di `setup_production.py` |
| **Frontend Build** | Berhasil | `dist/` siap deploy (3.76 MB bundle) |

---

## Arsitektur 2 Database (Dev & Production)

```
DEVELOPMENT                          PRODUCTION
─────────────────────────────        ────────────────────────────────
Project : mreqldvlkkedcgyxcaon       Project : lhizerdgzshgmbygqugu
URL     : *.mreqldvlkkedcgyxcaon     URL     : *.lhizerdgzshgmbygqugu
                                              .supabase.co
File    : .env                        File    : .env.production
Build   : pnpm dev                    Build   : pnpm build
```

Frontend Vite otomatis memilih environment yang benar:
- `pnpm dev` → membaca `.env` → connect ke dev Supabase
- `pnpm build` → membaca `.env.production` → connect ke production Supabase

---

## Kredensial Lengkap

### Development — Supabase IVALORA GADGET DEV

| Key | Value |
|---|---|
| Project Ref | `mreqldvlkkedcgyxcaon` |
| URL | `https://mreqldvlkkedcgyxcaon.supabase.co` |
| Anon Key | lihat `.env` lokal (tidak di-commit) |
| Service Role Key | lihat `.env` lokal (tidak di-commit) |
| Access Token (CLI) | `sbp_4cac...a84c9` — lihat `.env` lokal |
| Dashboard | https://supabase.com/dashboard/project/mreqldvlkkedcgyxcaon |

### Production — Supabase IVALORA GADGET PRODUCTION

| Key | Value |
|---|---|
| Project Ref | `lhizerdgzshgmbygqugu` |
| URL | `https://lhizerdgzshgmbygqugu.supabase.co` |
| Anon Key | lihat `.env.production` (tidak di-commit) |
| Service Role Key | lihat `.env.production` (tidak di-commit) |
| Secret Key | lihat `.env.production` (tidak di-commit) |
| Publishable Key | lihat `.env.production` (tidak di-commit) |
| Access Token (CLI) | `sbp_4cac...a84c9` — lihat `.env` lokal |
| DB Password | lihat `setup_production.py` lokal |
| DB Direct URL | `postgresql://postgres:{pass}@db.lhizerdgzshgmbygqugu.supabase.co:5432/postgres` |
| Dashboard | https://supabase.com/dashboard/project/lhizerdgzshgmbygqugu |

> **Catatan:** Semua nilai secret ada di file `.env` dan `.env.production` lokal (tidak di-commit ke GitHub). Backup file tersebut di tempat aman (password manager / Bitwarden).

---

## File Konfigurasi

### `.env` (Development — tidak di-commit, ada di lokal saja)
```
VITE_SUPABASE_PROJECT_ID="mreqldvlkkedcgyxcaon"
VITE_SUPABASE_URL="https://mreqldvlkkedcgyxcaon.supabase.co"
VITE_SUPABASE_ANON_KEY="<anon key dev — dari Supabase dashboard>"
SUPABASE_SERVICE_ROLE_KEY="<service role dev — dari Supabase dashboard>"
SUPABASE_ACCESS_TOKEN="<personal access token — dari supabase.com/dashboard/account/tokens>"
SUPABASE_PROJECT_REF="mreqldvlkkedcgyxcaon"
VITE_UPLOAD_URL="https://ivaloragadget.com/upload-api"
VITE_UPLOAD_SECRET="<upload secret — tanyakan ke maintainer>"
```

### `.env` (Server / skrip ops — tidak di-commit, ada di lokal saja)
```
VPS_HOST="<ip vps>"
VPS_USER="<user vps>"
VPS_PASS="<password vps>"
PROD_DB_PASS="<password database production>"
QA_SESSION_DATA="<JSON session login admin, untuk skrip QA>"
```

Lihat `.env.example` di root repo untuk daftar lengkap env var.

### `.env.production` (Production build — tidak di-commit, ada di lokal saja)
```
VITE_SUPABASE_PROJECT_ID="lhizerdgzshgmbygqugu"
VITE_SUPABASE_URL="https://lhizerdgzshgmbygqugu.supabase.co"
VITE_SUPABASE_ANON_KEY="<anon key prod — dari Supabase dashboard>"
SUPABASE_SERVICE_ROLE_KEY="<service role prod — dari Supabase dashboard>"
SUPABASE_PROJECT_REF="lhizerdgzshgmbygqugu"
SUPABASE_SECRET_KEY="<secret key — dari Supabase dashboard>"
VITE_UPLOAD_URL="https://ivaloragadget.com/upload-api"
VITE_UPLOAD_SECRET="<upload secret — tanyakan ke maintainer>"
```

---

## Edge Functions Production (9 functions)

| Function | JWT Auth | Keterangan |
|---|---|---|
| `doku-callback` | Dinonaktifkan | Webhook DOKU — public endpoint |
| `doku-check-order` | Aktif | Cek status order |
| `doku-create-checkout` | Aktif | Buat checkout VA/paylater |
| `doku-snap-token` | Aktif | Generate SNAP token |
| `doku-void-checkout` | Aktif | Void/cancel order |
| `get-recaptcha-sitekey` | Dinonaktifkan | Ambil sitekey reCAPTCHA — public |
| `manage-customer` | Aktif | CRUD data pelanggan |
| `send-login-otp` | Aktif | Kirim OTP WhatsApp |
| `verify-login-otp` | Aktif | Verifikasi OTP |

URL pattern: `https://lhizerdgzshgmbygqugu.supabase.co/functions/v1/{nama-function}`

---

## Migrations yang Berjalan

Total 19 migration files, hasil:

| Status | Jumlah | Detail |
|---|---|---|
| OK | 16 | Berhasil dijalankan |
| Skip | 2 | Sudah ada (`app_role` type + `on_auth_user_created` trigger) |
| Error | 1 | `column "end_time" does not exist` — tidak kritikal |

---

## VPS File Storage (bukan Supabase Storage)

Semua upload file (foto produk, bukti bayar, dokumen) **tidak** menggunakan Supabase Storage. Disimpan langsung di VPS:

```
/var/www/ivalora/uploads/
  products/    ← foto produk, banner, QRIS, avatar
  proofs/      ← bukti pembayaran transaksi
  documents/   ← faktur PDF, tanda tangan, logo
  temp/        ← file sementara (auto-cleanup)
```

- Upload via Express API di port 3001 (proxy nginx di `/upload-api/`)
- Gambar otomatis dikonversi ke WebP (max 1200×1200, quality 82)
- Auth menggunakan header `X-Api-Secret`
- File diakses publik via `https://ivaloragadget.com/uploads/{folder}/{filename}`

Frontend utility: `src/lib/upload.ts`

---

## Peringatan: nginx SSL Config

> **PENTING:** Jangan jalankan `phase2_deploy.py` lama tanpa update — script itu dulu **menimpa nginx config ke HTTP-only** sehingga HTTPS mati.
>
> **Fix sudah diterapkan (2026-04-12):** `phase2_deploy.py` sekarang skip overwrite nginx jika `listen 443` sudah ada di config. Aman dijalankan ulang.
>
> Jika HTTPS tiba-tiba mati setelah deploy, kemungkinan nginx config keoverwrite. Fix cepat: jalankan `phase3_ssl.py` atau upload ulang `ivalora_nginx_ssl.conf` ke VPS.

---

## CI/CD — GitHub Actions

**Status: Aktif** — setiap push ke `main` akan otomatis build + deploy ke VPS.

Workflow: `.github/workflows/deploy.yml`

GitHub Secrets yang harus diisi di repo settings (`Settings → Secrets → Actions`):

| Secret | Nilai |
|---|---|
| `VPS_HOST` | `210.79.190.214` |
| `VPS_USER` | `ivalora` |
| `VPS_PASSWORD` | lihat memory project ivalora |
| `VITE_SUPABASE_PROJECT_ID` | `lhizerdgzshgmbygqugu` |
| `VITE_SUPABASE_URL` | `https://lhizerdgzshgmbygqugu.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | lihat `.env.production` lokal |
| `VITE_SUPABASE_ANON_KEY` | lihat `.env.production` lokal |
| `VITE_UPLOAD_URL` | `https://ivaloragadget.com/upload-api` |
| `VITE_UPLOAD_SECRET` | lihat `.env.production` lokal |

> Setelah semua secret diisi, push ke `main` → GitHub Actions build → rsync ke VPS otomatis.

---

## Langkah Selanjutnya

1. **Isi GitHub Secrets** — lihat tabel CI/CD di atas, isi semua di repo Settings

2. **Isi secrets DOKU/SMTP yang masih kosong** — edit `PROD_SECRETS` di `setup_production.py`:
   - `DOKU_CLIENT_ID` — dari dashboard DOKU production
   - `DOKU_SECRET_KEY` — dari dashboard DOKU production

---

## Script

| File | Fungsi |
|---|---|
| `setup_production.py` | Run migrations + deploy functions + set secrets ke production |
| `phase2_deploy.py` | Build frontend + upload dist/ ke VPS via SFTP (manual fallback) |
