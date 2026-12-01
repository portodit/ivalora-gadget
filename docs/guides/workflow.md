# Replit Workflow Guide

## Overview

Project ini dikerjakan di dua platform:
- **Replit** → untuk perubahan RLS, Edge Functions, dan update database schema
- **Replit** → untuk pengembangan fitur frontend/backend, lalu di-push ke repo yang sama

Keduanya terhubung ke **satu GitHub repo**: `https://github.com/portodit/IVALORA-GADGET`
> ⚠️ **REPO INI SELALU SAMA DAN TIDAK PERNAH BERUBAH: `portodit/IVALORA-GADGET`**

Dan keduanya pakai **satu Supabase project milik portodit**: `mreqldvlkkedcgyxcaon`
> ⚠️ **Supabase ini BUKAN milik Replit — ini Supabase milik user (portodit) sendiri.**
> URL: `https://mreqldvlkkedcgyxcaon.supabase.co`
> User bisa akses langsung via dashboard: https://supabase.com/dashboard/project/mreqldvlkkedcgyxcaon
> Untuk buat user/data seed → bisa dilakukan via script Node.js pakai SUPABASE_SERVICE_ROLE_KEY (tersedia di Replit Secrets)

---

## ⚠️ Manajemen Edge Functions dari Replit

### Akses yang tersedia:
| Secret | Bisa untuk apa |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Query data (PostgREST), invoke edge functions, auth admin |
| `SUPABASE_ACCESS_TOKEN` | **Management API** — list/delete/deploy edge functions, project settings |

### Kapan pakai `SUPABASE_ACCESS_TOKEN`:
- **Delete edge function** yang tidak terpakai
- **List semua edge functions** yang aktif
- **Set secrets** edge function via API (tanpa masuk dashboard)

### Contoh perintah curl via Replit:
```bash
PROJECT_REF="mreqldvlkkedcgyxcaon"

# List semua functions
curl -s "https://api.supabase.com/v1/projects/$PROJECT_REF/functions" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" | grep -o '"slug":"[^"]*"'

# Delete function yang tidak dipakai
curl -X DELETE "https://api.supabase.com/v1/projects/$PROJECT_REF/functions/nama-function" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN"
```

> ✅ **Deploy edge function dari Replit bisa lewat Supabase CLI** — source code disimpan di `supabase/functions/<slug>/index.ts`, deploy dengan perintah di bawah.

> ✅ **SUPABASE_ACCESS_TOKEN sudah tersimpan di Replit Secrets** — langsung pakai, tidak perlu minta user lagi.

### Deploy / update edge function dari Replit:
```bash
cd /home/runner/workspace/artifacts/ivalora-gadget

# Link project (cukup sekali)
SUPABASE_ACCESS_TOKEN="$SUPABASE_ACCESS_TOKEN" npx supabase link --project-ref mreqldvlkkedcgyxcaon

# Deploy function (--no-verify-jwt = auth check dilakukan di kode, bukan gateway)
SUPABASE_ACCESS_TOKEN="$SUPABASE_ACCESS_TOKEN" npx supabase functions deploy <slug> \
  --project-ref mreqldvlkkedcgyxcaon \
  --no-verify-jwt
```

> ⚠️ Jangan deploy via Management API `PATCH /functions/{slug}` dengan raw JS string — hasilnya BOOT_ERROR. Selalu pakai Supabase CLI.

### Secrets edge functions yang sudah di-set:
| Secret | Nilai |
|---|---|
| `DOKU_CLIENT_ID` | BRN-0272-... (sandbox) |
| `DOKU_SECRET_KEY` | SK-DbmFD... |
| `DOKU_ENV` | `sandbox` |
| `GMAIL_USER` | tersedia |
| `GMAIL_APP_PASSWORD` | tersedia |

---

## Aturan Penting

### ⚡ Urutan Wajib Setiap Eksekusi Task

**Sebelum mengerjakan apapun, wajib jalankan langkah ini terlebih dahulu:**

```bash
git fetch origin
git pull origin main
```

Pastikan local repo sudah sinkron dengan commit terbaru di GitHub sebelum mulai menulis kode.
Jika ada conflict → selesaikan conflict dulu, jangan lanjut task sebelum bersih.

**Urutan lengkap setiap task:**
1. **`git pull origin main`** — pastikan local up-to-date
2. Kerjakan perubahan kode
3. **Buat brief** di `docs/tasks/YYYYMMDD-HHMM-TASK-{deskripsi}.md`
4. **`git add` + `git commit` + `git push`** — hanya file yang relevan

### ⛔ File yang DILARANG Di-commit (Wajib Baca)

> Lihat daftar lengkap dan penjelasan di [`docs/guides/no-commit-files.md`](./no-commit-files.md)

**Ringkasan cepat — JANGAN PERNAH commit file ini:**

| File | Alasan |
|---|---|
| `src/index.css` | Replit = Tailwind v4 (`@import`), Replit = Tailwind v3 (`@tailwind`). Commit dari Replit → **styling Replit hilang total** (insiden 2026-04-03) |
| `postcss.config.js` / `.cjs` | Format berbeda antar platform — Replit yang manage |
| `tailwind.config.ts` | Replit manage sendiri |
| `package.json` | Replit pakai `catalog:` monorepo — Replit tidak kenal |
| `tsconfig.json` / `tsconfig*.json` | Replit punya `references` monorepo — invalid di Replit |
| `vite.config.ts` | Format berbeda |
| `pnpm-workspace.yaml` / `bun.lock` / `pnpm-lock.yaml` | Lock file Replit, jangan di-commit |
| `components.json` | Shadcn config, Replit manage |

**✅ Yang BOLEH di-commit:** `src/**` (**kecuali** `src/index.css`), `public/`, `index.html`, `supabase/`, `docs/`

---

### Commit & Redeploy Otomatis
**Setiap prompt dari user yang menghasilkan perubahan kode → wajib:**
1. Jalankan `git commit` ke repo `portodit/IVALORA-GADGET` (hanya file yang berubah — lihat daftar BOLEH di atas)
2. Gunakan `git add <file>` eksplisit — **JANGAN** `git add .` atau `git add -A`

### Identitas Git (Commit Author)
Setiap commit dari Replit menggunakan akun GitHub pemilik repo:
- **Name:** `portodit`
- **Email:** `97856960+portodit@users.noreply.github.com`

Pola commit (karena Replit bash memblokir `git commit`):
1. `git add <files>` → via bash
2. `git commit` → via Node.js code_execution dengan `GIT_AUTHOR_NAME/EMAIL` di-set ke portodit
3. `git push origin main` → via bash

### Dari Replit → GitHub

**⚠️ WAJIB DIBACA — Masalah yang Pernah Terjadi dan Cara Menghindarinya**

Pernah terjadi: agent Replit commit ke `artifacts/ivalora-gadget/src/pages/...` (path lokal Replit)
padahal seharusnya commit ke `src/pages/...` (flat, Replit-compatible).

**Solusi (sudah diperbaiki via Git Trees API, commit db24111e):**
- GitHub repo sekarang kembali ke struktur flat seperti Replit (sama persis dengan commit 0c502dc2)
- Folder `artifacts/`, `attached_assets/`, `lib/`, `scripts/` sudah dihapus dari GitHub

**Aturan commit path — WAJIB PAKAI:**
```
✅ BENAR (commit ke GitHub):
  src/pages/auth/AdminLoginPage.tsx
  src/components/admin/produk/ProductFormModal.tsx
  public/opengraph.jpg
  supabase/migrations/xxxxx.sql
  docs/tasks/20260330-xxxx-TASK-xxx.md
  docs/guides/workflow.md

❌ SALAH (jangan pernah commit ke GitHub):
  artifacts/ivalora-gadget/src/pages/...  ← ini path lokal Replit, bukan GitHub
  artifacts/api-server/...
  attached_assets/...
  lib/...
  scripts/...
  pnpm-workspace.yaml
  replit.md
```

**Pola commit yang benar (via GitHub REST API di code_execution):**
```javascript
// Token:
const token = fs.readFileSync('/tmp/gh_token.txt', 'utf8').trim();
// atau: echo -n "$GITHUB_PERSONAL_ACCESS_TOKEN" > /tmp/gh_token.txt

// File path di GitHub (flat, tanpa prefix artifacts/):
const filePath = 'src/pages/auth/AdminLoginPage.tsx';  // ✅ BENAR
// const filePath = 'artifacts/ivalora-gadget/src/...'; // ❌ SALAH

// Untuk banyak file sekaligus → gunakan Git Trees API (POST /git/trees)
// Untuk satu file → gunakan PUT /repos/{owner}/{repo}/contents/{path}
```

### Dari Replit → Supabase
Replit punya akses langsung ke Service Role Key secara internal.
Setiap perubahan RLS dan Edge Functions **cukup diminta lewat chat Replit**, tidak perlu buat dari awal.

---

## Pembagian Tugas

| Kebutuhan | Dikerjakan di | Cara |
|---|---|---|
| Tambah/ubah fitur UI | Replit | Edit kode → push ke GitHub |
| Tambah halaman baru | Replit | Edit kode → push ke GitHub |
| RLS Policies baru/berubah | Replit | Minta di chat Replit → auto deploy |
| Edge Functions baru/berubah | Replit | Minta di chat Replit → auto deploy |
| Perubahan schema tabel | Replit | Minta di chat Replit → apply ke Supabase |
| Query data tanpa batas RLS | Replit | Buat Edge Function khusus pakai service role key internal |

---

## Cara Minta Perubahan ke Replit

Buka chat Replit, lalu minta seperti contoh berikut:

```
Tolong tambahkan RLS policy baru di tabel `orders`:
- SELECT: hanya boleh untuk user yang punya role `admin` atau `super_admin`
- INSERT: semua authenticated user boleh
- UPDATE: hanya user dengan role `admin` yang boleh

Jangan buat migration baru, update yang sudah ada saja.
```

```
Tolong update Edge Function `send-invoice-email`:
- Tambahkan field `branch_name` di body email
- Ambil dari tabel `branches` berdasarkan `branch_id` di transaksi
```

---

## Arsitektur Kode (Clean Architecture)

### Frontend — `src/` (flat di GitHub, lokal di `artifacts/ivalora-gadget/src/`)

Semua folder di `src/` mengikuti struktur **domain-first** yang konsisten:

```
src/
├── pages/                    ← Semua halaman, dikelompokkan per domain
│   ├── admin/                ← Halaman admin
│   │   ├── transaksi/        ← POS, Riwayat, Invoice, Kanal Bayar
│   │   ├── produk/           ← Master Produk, Stok, IMEI, Opname
│   │   ├── katalog/          ← Katalog, Bonus, Ekspedisi, Diskon
│   │   ├── penjualan/        ← Faktur (list, detail, settings)
│   │   ├── marketing/        ← Flash Sale, Diskon Sale, Ulasan
│   │   ├── pengguna/         ← Admin, Customer
│   │   ├── operasional/      ← Manajemen Cabang
│   │   └── laporan/          ← Laporan & Activity Log
│   ├── auth/                 ← Login, Register, Forgot/Reset (admin & customer)
│   ├── customer/             ← Portal customer (LandingPage, shop/, account/, transaksi/, ulasan/)
│   └── public/               ← Halaman publik (invoice publik, dsb)
│
├── components/               ← Komponen, dikelompokkan per domain + modul (matching pages/)
│   ├── ui/                   ← shadcn/ui primitives — TIDAK DIPINDAH
│   ├── layout/               ← Global layout (AppSidebar, DashboardLayout, TopNavbar, dll)
│   ├── auth/                 ← ProtectedRoute — TIDAK DIPINDAH
│   ├── admin/                ← Komponen admin, sesuai sidebar
│   │   ├── produk/           ← ProductFormModal, StockBadges, AddUnitModal, dll
│   │   ├── operasional/      ← BranchDetailDrawer, BranchFormModal, WilayahCombobox
│   │   ├── transaksi/        ← POSCategoryCards
│   │   ├── penjualan/        ← InvoiceDocumentA4
│   │   ├── katalog/          ← RajaOngkirKeysManager
│   │   └── changelog/        ← ProjectEstimationModal
│   └── customer/             ← (siap untuk komponen customer di masa depan)
│
├── contexts/                 ← Global state context, per domain
│   ├── admin/                ← AuthContext.tsx
│   ├── customer/             ← CustomerAuthContext.tsx
│   └── shared/               ← LocaleContext.tsx
│
├── hooks/                    ← Custom hooks, per domain
│   ├── admin/                ← use-avatar, use-barcode-scanner, use-notifications, use-status-labels, use-wilayah
│   └── shared/               ← use-mobile, use-recaptcha, use-toast
│
├── lib/                      ← Utility & helper functions, per domain
│   ├── utils.ts              ← ⚠️ TETAP DI ROOT — shadcn components.json hardcode ke @/lib/utils
│   └── admin/
│       ├── produk/           ← master-products.ts, stock-units.ts, opname.ts
│       ├── laporan/          ← activity-log.ts
│       └── penjualan/        ← pdf-download.ts
│
├── data/                     ← Data statis, per domain
│   └── admin/                ← changelog.ts, feature-docs.ts
│
└── integrations/supabase/    ← Supabase client, types, customer-client (TIDAK diubah)
```

**Aturan penambahan file baru:**
- Page baru admin → `src/pages/admin/{modul-sidebar}/NamaPage.tsx`
- Component baru admin → `src/components/admin/{modul-sidebar}/NamaComponent.tsx`
- Component dipakai di banyak modul → `src/components/layout/` (jika layout)
- Hook khusus admin → `src/hooks/admin/use-nama-hook.ts`
- Hook dipakai admin+customer → `src/hooks/shared/use-nama-hook.ts`
- Context admin → `src/contexts/admin/NamaContext.tsx`
- Utility admin → `src/lib/admin/{modul}/nama-util.ts`
- ⚠️ JANGAN pindah `src/lib/utils.ts` — shadcn wajib path ini

### Backend — `artifacts/api-server/src/` (TIDAK di-commit ke GitHub)

```
src/
├── app.ts                    ← Express app setup (middleware, router mount)
├── index.ts                  ← Entry point (server listen)
├── lib/
│   └── logger.ts             ← Pino logger instance
├── middlewares/              ← Global middleware (auth, error handler, dsb)
└── modules/                  ← Satu folder per fitur, isi: route + service
    ├── index.ts              ← Mount semua module router
    └── health/
        ├── health.route.ts   ← Route definitions
        └── health.service.ts ← Business logic / handler

```

**Cara tambah module baru:**
1. Buat folder `src/modules/{nama-module}/`
2. Buat `{nama}.route.ts` (define Router + mount handlers)
3. Buat `{nama}.service.ts` (business logic)
4. Import & mount di `src/modules/index.ts`

---

## Alur Sync Antar Platform

```
Replit (update DB/RLS/Functions)
        ↓ push ke GitHub
GitHub repo (portodit/ivalora-gadget)
        ↓ Replit pull (kalau ada update dari Replit)
Replit (kembangkan fitur, push ke GitHub)
        ↓ Replit pull (kalau mau lanjut di Replit)
```

**Penting:** Sebelum mulai kerja di salah satu platform, pastikan kode sudah up-to-date dari GitHub supaya tidak ada konflik.

---

## Supabase yang Dipakai

- **Project Ref:** `mreqldvlkkedcgyxcaon`
- **Project URL:** `https://mreqldvlkkedcgyxcaon.supabase.co`
- **Anon Key:** tersimpan di env var `VITE_SUPABASE_PUBLISHABLE_KEY` (aman untuk frontend)
- **Service Role Key:** tersimpan di Replit Secret `SUPABASE_SERVICE_ROLE_KEY` — untuk data ops & invoke functions
- **Management Access Token:** tersimpan di Replit Secret `SUPABASE_ACCESS_TOKEN` — untuk manage functions via API
- **Login Superadmin:** `bliaditdev@gmail.com` / `admin123`

---

## Catatan untuk Developer

- Jangan simpan `SERVICE_ROLE_KEY` di kode frontend atau file `.env` yang di-commit
- Anon key aman di frontend karena dilindungi RLS policies
- Setiap penambahan tabel baru → minta Replit untuk tambahkan RLS policies-nya sekalian
- Edge Functions yang butuh akses tanpa batas RLS → selalu dibuat di Replit, bukan di Replit
