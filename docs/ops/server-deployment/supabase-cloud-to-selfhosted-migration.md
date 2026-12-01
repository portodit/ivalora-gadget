# Supabase Cloud → Self-hosted: Setup & Migrasi Lengkap

**Dibuat:** 2026-04-12  
**Penulis:** Claude (Cloud Architect mode)  
**Status:** 📋 Referensi — jalankan saat siap upgrade VPS

---

## 1. KONDISI SEKARANG (Supabase Cloud)

### Identitas Project
```
Project Name : ivalora
Project Ref  : mreqldvlkkedcgyxcaon
Organization : wbhwikrbikzssdbqbfbf
Region       : (Supabase default — ap-southeast-1 Singapore)
URL          : https://mreqldvlkkedcgyxcaon.supabase.co
```

### Versi Runtime
```
PostgreSQL : 17.6.1
GoTrue     : 2.188.1 (Auth service)
```

### Komponen yang Aktif
| Komponen | Detail |
|---|---|
| **PostgreSQL** | Database utama — semua tabel transaksi, produk, customer, IMEI |
| **GoTrue (Auth)** | Login admin dengan OTP 2FA, JWT session |
| **PostgREST** | REST API otomatis dari schema PostgreSQL |
| **Edge Functions** | 9 fungsi Deno (lihat section 2) |
| **Storage** | Bucket untuk foto produk, bukti transfer |
| **Realtime** | Subscription perubahan data (opsional) |

### 9 Edge Functions yang Ada
```
supabase/functions/
├── doku-callback/         ← Webhook dari DOKU saat pembayaran berhasil
├── doku-check-order/      ← Cek status order DOKU (polling)
├── doku-create-checkout/  ← Buat VA/PayLater order ke DOKU
├── doku-snap-token/       ← Generate SNAP token DOKU
├── doku-void-checkout/    ← Batalkan order DOKU
├── get-recaptcha-sitekey/ ← Ambil sitekey reCAPTCHA
├── manage-customer/       ← Cari/merge data customer
├── send-login-otp/        ← Kirim kode OTP via email
└── verify-login-otp/      ← Verifikasi kode OTP
```

### Migrations yang Sudah Dijalankan
```
supabase/migrations/
├── 20260329* (4 files) ← Schema awal: tabel utama
├── 20260330063717      ← DOKU fields
├── 20260403* (6 files) ← Berbagai update schema
├── 20260404040740      ← Update lanjutan
├── 20260405*           ← Shipping, admin notes, cancellation, seed data
├── 20260406000100      ← Seed payment method Mandiri
└── 20260412000001      ← ADD COLUMN split_channels JSONB ← terbaru
```

### Secrets di Supabase (tidak boleh di-commit ke git)
```
DOKU_CLIENT_ID
DOKU_SECRET_KEY
DOKU_ENV
SMTP_USER
SMTP_PASS
DOKU_MERCHANT_PRIVATE_KEY
DOKU_MERCHANT_PUBLIC_KEY
```

---

## 2. KAPAN MIGRASI KE SELF-HOSTED?

### Trigger untuk Migrasi
Pertimbangkan migrasi saat **salah satu** kondisi ini terpenuhi:

| Kondisi | Threshold |
|---|---|
| Database size mendekati limit | > 400 MB (free) atau > 7 GB (Pro) |
| Biaya Supabase Pro | Sudah bayar > 3 bulan, mau hemat |
| Kebutuhan kontrol penuh | Custom PostgreSQL extensions, config khusus |
| VPS sudah di-upgrade | RAM ≥ 8 GB tersedia |

### Jangan Migrasi Saat
- VPS masih 2GB RAM (tidak cukup untuk stack Supabase self-hosted)
- Aplikasi sedang ramai / peak season
- Tidak ada jadwal maintenance window

---

## 3. SPESIFIKASI VPS UNTUK SELF-HOSTED SUPABASE

Supabase self-hosted menjalankan **6–8 Docker container** sekaligus:

| Container | RAM Usage | Fungsi |
|---|---|---|
| `supabase-db` (PostgreSQL) | ~300 MB | Database utama |
| `supabase-kong` | ~150 MB | API Gateway |
| `supabase-auth` (GoTrue) | ~100 MB | Autentikasi |
| `supabase-rest` (PostgREST) | ~80 MB | REST API |
| `supabase-realtime` | ~100 MB | WebSocket realtime |
| `supabase-storage` | ~80 MB | File storage |
| `supabase-imgproxy` | ~100 MB | Image transformation |
| `supabase-studio` | ~200 MB | Dashboard UI (opsional) |
| **Total** | **~1.1–1.5 GB** | + OS overhead ~400MB |

**Rekomendasi VPS untuk self-hosted:**
```
Minimum : 4 GB RAM, 2 vCPU, 40 GB SSD
Nyaman  : 8 GB RAM, 4 vCPU, 80 GB SSD
```

VPS sekarang (1.9 GB RAM) → **tidak cukup**. Upgrade dulu sebelum migrasi.

---

## 4. LANGKAH MIGRASI (Step-by-step)

### PRE-MIGRATION CHECKLIST
- [ ] VPS baru sudah ready (min 4GB RAM)
- [ ] Tentukan maintenance window (matikan transaksi baru sementara)
- [ ] Backup manual sebelum mulai
- [ ] Test semua langkah di staging dulu jika memungkinkan

---

### STEP 1 — Export dari Supabase Cloud

#### 1a. Export Database (Schema + Data)
```bash
# Install supabase CLI dulu jika belum ada
npm install -g supabase

# Login
supabase login
# masukkan token: <SUPABASE_ACCESS_TOKEN>

# Link ke project
supabase link --project-ref mreqldvlkkedcgyxcaon

# Dump SEMUA (schema + data)
supabase db dump \
  --db-url "postgresql://postgres.[ref]:[password]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres" \
  -f full_backup_$(date +%Y%m%d).sql

# Atau pakai pg_dump langsung (lebih fleksibel):
pg_dump \
  "postgresql://postgres.mreqldvlkkedcgyxcaon:[DB_PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres" \
  --format=custom \
  --file=ivalora_backup_$(date +%Y%m%d).dump \
  --verbose
```

> **DB Password** ada di Supabase Dashboard → Settings → Database → Connection string

#### 1b. Export Auth Users
```bash
# Auth users tidak ikut pg_dump biasa — perlu Management API
curl -X GET \
  "https://api.supabase.com/v1/projects/mreqldvlkkedcgyxcaon/auth/users?page=1&per_page=500" \
  -H "Authorization: Bearer <SUPABASE_ACCESS_TOKEN>" \
  > auth_users_backup.json
```

#### 1c. Export Storage Files
```bash
# List semua bucket
curl -X GET \
  "https://mreqldvlkkedcgyxcaon.supabase.co/storage/v1/bucket" \
  -H "Authorization: Bearer [SERVICE_ROLE_KEY]" \
  > buckets.json

# Download semua file per bucket
# (gunakan Supabase CLI atau script Python)
supabase storage cp --recursive ss:///[bucket-name] ./storage_backup/[bucket-name]
```

#### 1d. Catat Semua Secrets/Config
Sebelum migrasi, pastikan punya catatan semua secrets yang ada di Supabase:
```
DOKU_CLIENT_ID          = [catat dari Supabase Dashboard → Edge Functions → Secrets]
DOKU_SECRET_KEY         = [catat]
DOKU_ENV                = [catat]
SMTP_USER               = [catat]
SMTP_PASS               = [catat]
DOKU_MERCHANT_PRIVATE_KEY = [catat — isi file merchant_private_pkcs8.pem]
DOKU_MERCHANT_PUBLIC_KEY  = [catat]
```

---

### STEP 2 — Install Supabase Self-hosted di VPS Baru

#### 2a. Install Docker
```bash
# Di VPS baru (Ubuntu 24.04)
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
sudo systemctl enable docker
sudo systemctl start docker

# Verifikasi
docker --version
docker compose version
```

#### 2b. Clone Supabase
```bash
git clone --depth 1 https://github.com/supabase/supabase
cd supabase/docker

# Copy env template
cp .env.example .env
```

#### 2c. Konfigurasi .env Supabase Self-hosted
Edit `supabase/docker/.env`:
```bash
# ── WAJIB DIGANTI ──────────────────────────────────────────
POSTGRES_PASSWORD=ganti_password_kuat_disini

# Generate dengan: openssl rand -base64 32
JWT_SECRET=generate_random_string_32chars

# Generate dengan: openssl rand -base64 32
ANON_KEY=generate_jwt_anon_key
SERVICE_ROLE_KEY=generate_jwt_service_role_key

# Dashboard Supabase Studio
DASHBOARD_USERNAME=admin
DASHBOARD_PASSWORD=password_dashboard_kuat

# Domain self-hosted
SITE_URL=https://ivaloragadget.com
API_EXTERNAL_URL=https://api.ivaloragadget.com  # atau subdomain khusus

# SMTP untuk OTP
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=[sama dengan secrets lama]
SMTP_PASS=[sama dengan secrets lama]
SMTP_SENDER_NAME=IVALORA GADGET
```

> **PENTING:** `ANON_KEY` dan `SERVICE_ROLE_KEY` adalah JWT yang di-sign dengan `JWT_SECRET`.
> Setelah generate, update juga di `.env` project React (VITE_SUPABASE_ANON_KEY dll).

#### 2d. Jalankan Self-hosted Supabase
```bash
cd supabase/docker
docker compose up -d

# Cek semua container jalan
docker compose ps

# Monitor log
docker compose logs -f supabase-db
```

---

### STEP 3 — Import Data ke Self-hosted

#### 3a. Import Database
```bash
# Copy backup ke VPS baru
scp ivalora_backup_YYYYMMDD.dump user@vps-baru:/home/user/

# Masuk ke container PostgreSQL
docker exec -it supabase-db bash

# Atau langsung dari host:
docker exec -i supabase-db psql \
  -U postgres \
  -d postgres \
  -c "CREATE DATABASE ivalora;" 2>/dev/null || true

pg_restore \
  --host=localhost \
  --port=5432 \
  --username=postgres \
  --dbname=postgres \
  --verbose \
  --no-owner \
  --no-privileges \
  /home/user/ivalora_backup_YYYYMMDD.dump
```

#### 3b. Import Auth Users
Auth users perlu dimasukkan manual karena format berbeda per versi GoTrue.
```bash
# Gunakan Supabase Admin API di instance baru
# (jalankan script import dari auth_users_backup.json)
curl -X POST \
  "http://localhost:9999/admin/users" \
  -H "Authorization: Bearer [SERVICE_ROLE_KEY]" \
  -H "Content-Type: application/json" \
  -d '{"email": "...", "email_confirmed": true, ...}'
```

#### 3c. Upload Storage Files
```bash
# Sync folder storage_backup/ ke Supabase Storage baru
supabase storage cp --recursive ./storage_backup/ ss:///
```

---

### STEP 4 — Deploy Edge Functions ke Self-hosted

Edge Functions di self-hosted berjalan via **Deno** (sama seperti cloud):
```bash
# Deploy semua functions
supabase functions deploy doku-callback \
  --project-ref local \
  --local

# Atau loop semua:
for fn in doku-callback doku-check-order doku-create-checkout \
          doku-snap-token doku-void-checkout get-recaptcha-sitekey \
          manage-customer send-login-otp verify-login-otp; do
  supabase functions deploy $fn --local
done

# Set secrets di self-hosted
supabase secrets set \
  DOKU_CLIENT_ID="..." \
  DOKU_SECRET_KEY="..." \
  DOKU_ENV="production" \
  SMTP_USER="..." \
  SMTP_PASS="..." \
  --local
```

---

### STEP 5 — Update Frontend Config

Setelah self-hosted berjalan, update `.env` project React:
```bash
# Dari:
VITE_SUPABASE_URL="https://mreqldvlkkedcgyxcaon.supabase.co"
VITE_SUPABASE_ANON_KEY="eyJhbGci..."

# Ke:
VITE_SUPABASE_URL="https://api.ivaloragadget.com"  # atau IP VPS baru
VITE_SUPABASE_ANON_KEY="[ANON_KEY baru yang di-generate]"
```

Lalu rebuild dan deploy ulang:
```bash
pnpm build
python docs/tasks/SERVER\ DEPLOYMENT/phase2_deploy.py
```

---

### STEP 6 — Update DOKU Webhook URL

Login ke dashboard DOKU → ganti callback URL dari:
```
https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback
```
Ke:
```
https://api.ivaloragadget.com/functions/v1/doku-callback
```

---

### STEP 7 — Verifikasi & Cutover

```bash
# Checklist sebelum switch traffic:
# [ ] Login admin bisa masuk
# [ ] OTP terkirim via email
# [ ] Transaksi baru bisa dibuat
# [ ] DOKU payment flow berjalan
# [ ] Foto produk tampil
# [ ] Data lama semua ada

# Kalau semua OK, update DNS / reverse proxy ke self-hosted
# Matikan Supabase Cloud (atau biarkan free tier tetap jalan sebagai backup)
```

---

## 5. ROLLBACK PLAN

Kalau ada masalah saat migrasi:
1. Supabase Cloud **tetap jalan** selama proses migrasi (jangan langsung dimatikan)
2. Kembalikan `VITE_SUPABASE_URL` ke URL Cloud lama
3. Rebuild + deploy ulang → traffic balik ke Cloud
4. Investigasi masalah di self-hosted tanpa pressure

---

## 6. ESTIMASI WAKTU MIGRASI

| Tahap | Estimasi |
|---|---|
| Setup VPS baru + Docker | 1–2 jam |
| Install Supabase self-hosted | 1 jam |
| Export data dari Cloud | 30 menit |
| Import + verifikasi data | 2–3 jam |
| Deploy Edge Functions | 30 menit |
| Update config + rebuild | 30 menit |
| Testing menyeluruh | 2–3 jam |
| **Total** | **~8–10 jam** (1 hari kerja) |

Lakukan saat **hari tidak ramai** (weekend / malam hari).

---

## 7. RINGKASAN KEPUTUSAN

| Pertanyaan | Jawaban |
|---|---|
| Bisa pindah total? | **Ya, 100%** — PostgreSQL standar |
| Data hilang saat pindah? | **Tidak**, kalau ikuti langkah di atas |
| Edge Functions bisa dibawa? | **Ya** — file Deno-nya sama persis |
| Auth users bisa dibawa? | **Ya** — via Admin API |
| Storage files bisa dibawa? | **Ya** — download + upload ulang |
| Butuh rewrite kode? | **Tidak** — hanya ganti URL di .env |
| Kapan sebaiknya pindah? | Saat VPS sudah 4GB+ RAM dan sudah stabil 6+ bulan |
