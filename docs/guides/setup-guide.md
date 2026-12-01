# [MUST-READ] Panduan Setup Ivalora Gadget di Replit

> Dibuat: 2026-04-09
> Berdasarkan pengalaman setup aktual — baca ini sebelum mulai apapun.

---

## ✅ Status Konfigurasi Aktif

| Item | Nilai |
|------|-------|
| **Supabase Project Ref** | `mreqldvlkkedcgyxcaon` |
| **Supabase URL** | `https://mreqldvlkkedcgyxcaon.supabase.co` |
| **Anon Key** | tersimpan di `.env` dan Replit Secrets `VITE_SUPABASE_PUBLISHABLE_KEY` |
| **Service Role Key** | tersimpan di Replit Secrets `SUPABASE_SERVICE_ROLE_KEY` |
| **Supabase Access Token** | tersimpan di Replit Secrets `SUPABASE_ACCESS_TOKEN` |
| **DB Password** | tersimpan di Replit Secrets `SUPABASE_DB_PASSWORD` |
| **SMTP Gmail** | `bliaditdev@gmail.com` — sudah di-set di Supabase Edge Function secrets |
| **Dev Port** | `5173` |
| **Tailwind Version** | **v4** (bukan v3) |

> ⚠️ `.env` di repo GitHub masih berisi project ref lama (`uelcmqbfidyqupctxovd`).
> Project aktif yang dipakai adalah `mreqldvlkkedcgyxcaon`.
> Setelah clone, **wajib update `.env`** seperti di bawah.

---

## 🚀 Langkah Setup dari Nol

### 1. Clone repo ke folder artifacts

```bash
git clone https://github.com/portodit/ivalora-gadget.git artifacts/ivalora-gadget
cd artifacts/ivalora-gadget
git update-index --skip-worktree src/index.css
```

### 2. Update `.env` ke Supabase yang benar

Ganti isi `artifacts/ivalora-gadget/.env` menjadi:

```env
VITE_SUPABASE_PROJECT_ID="mreqldvlkkedcgyxcaon"
VITE_SUPABASE_PUBLISHABLE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yZXFsZHZsa2tlZGNneXhjYW9uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MTA5MTAsImV4cCI6MjA5MDI4NjkxMH0.7H-r1F_cjnrkta3wcp-NkAIjple3ylTGc6IKzZHiKfw"
VITE_SUPABASE_URL="https://mreqldvlkkedcgyxcaon.supabase.co"
```

### 3. Update `supabase/config.toml`

```toml
project_id = "mreqldvlkkedcgyxcaon"
```

### 4. Update `package.json` — Tailwind v3 → v4

Di `devDependencies`, ganti:

```json
"tailwindcss": "^4.1.14",
"@tailwindcss/vite": "^4.1.14"
```

Hapus:
- `"replit-tagger"` — plugin khusus Replit, tidak dipakai di Replit
- `"autoprefixer"` — tidak dibutuhkan dengan Tailwind v4
- `"postcss"` — tidak dibutuhkan dengan `@tailwindcss/vite`

### 5. Kosongkan `postcss.config.cjs`

```js
module.exports = {};
```

### 6. Ganti `vite.config.ts` sepenuhnya

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  server: {
    host: "::",
    port: parseInt(process.env.PORT || "5173"),
    allowedHosts: true,           // ← WAJIB true (bukan "all") untuk Vite 5
    hmr: { overlay: false },
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
```

### 7. Tambahkan `@plugin` di `src/index.css`

Baris pertama CSS harus:

```css
@import "tailwindcss";
@plugin "tailwindcss-animate";
```

### 8. Install dependencies

```bash
pnpm install --filter ivalora-gadget
```

### 9. Buat `.replit-artifact/artifact.toml`

```bash
mkdir -p artifacts/ivalora-gadget/.replit-artifact
```

Isi `artifact.toml`:

```toml
kind = "web"
previewPath = "/"
title = "Ivalora Gadget"
version = "1.0.0"

[[services]]
localPort = 5173
name = "web"
paths = ["/"]

[services.development]
run = "pnpm --filter ivalora-gadget run dev"

[services.production]
serve = "static"

[services.production.build]
args = ["pnpm", "--filter", "ivalora-gadget", "run", "build"]

[services.production.build.env]
NODE_ENV = "production"
```

### 10. Daftarkan artifact & jalankan workflow

Panggil `verifyAndReplaceArtifactToml()` lalu restart workflow `artifacts/ivalora-gadget: web`.

---

## ⚠️ Hal yang Sering Salah

| Masalah | Penyebab | Solusi |
|---------|----------|--------|
| "Blocked request. This host is not allowed" | `allowedHosts: "all"` tidak valid di Vite 5 | Ganti ke `allowedHosts: true` |
| PostCSS error: cannot find module 'autoprefixer' | `postcss.config.cjs` masih referensi autoprefixer | Kosongkan jadi `module.exports = {}` |
| Supabase "Invalid API key" | `.env` masih pakai project ref lama `uelcmqbfidyqupctxovd` | Update `.env` ke `mreqldvlkkedcgyxcaon` |
| Port 8080 conflict | API Server sudah pakai port 8080 | Gunakan port 5173 untuk frontend |
| `replit-tagger` error | Package ini hanya untuk Replit | Hapus dari `package.json` dan `vite.config.ts` |
| Tailwind tidak terload | Tailwind v3 syntax tapi pakai v4 | Pastikan `package.json` pakai tailwindcss `^4.1.14` |

---

## 📊 Status Database

> Database sudah di-migration dan terisi data. **TIDAK PERLU jalankan migration ulang.**

Verifikasi via REST API:
```bash
SERVICE_ROLE_KEY="<dari Replit Secrets>"
curl "https://mreqldvlkkedcgyxcaon.supabase.co/rest/v1/branches?select=id,name" \
  -H "apikey: $SERVICE_ROLE_KEY" \
  -H "Authorization: Bearer $SERVICE_ROLE_KEY"
```

Tabel yang sudah ada dan berisi data:
- `branches` — 1 cabang (Eastern Park)
- `master_products` — 229+ produk
- `stock_status_labels`, `bonus_products`, `discount_codes`
- `transactions`, `stock_items`

---

## 🔑 Secrets yang Dibutuhkan di Replit

| Secret Key | Dipakai untuk |
|------------|---------------|
| `SUPABASE_SERVICE_ROLE_KEY` | Query data tanpa batas RLS |
| `SUPABASE_ACCESS_TOKEN` | Set secrets & manage edge functions via Supabase Management API |
| `SUPABASE_DB_PASSWORD` | Koneksi psql langsung (jarang dipakai dari Replit) |

---

## 📧 Setup Edge Function Secrets (Gmail SMTP untuk OTP)

> Wajib dilakukan setelah setup jika Edge Function `send-login-otp` belum bisa kirim email.
> **TANYAKAN ke user** sebelum melanjutkan: email Gmail dan App Password apa yang dipakai.

### Cara set secrets ke Supabase via Management API:

```bash
ACCESS_TOKEN=$(printenv SUPABASE_ACCESS_TOKEN)
PROJECT_REF="mreqldvlkkedcgyxcaon"

curl -s -X POST \
  "https://api.supabase.com/v1/projects/${PROJECT_REF}/secrets" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '[
    {"name": "SMTP_USER", "value": "EMAIL_GMAIL_DISINI"},
    {"name": "SMTP_PASS", "value": "APP_PASSWORD_16_DIGIT_DISINI"}
  ]'
```

### Cara buat Gmail App Password (tanyakan ke user):
1. Buka [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
2. Pilih app: **Mail**, device: **Other** → ketik "Ivalora"
3. Copy 16-digit password yang muncul (tanpa spasi)

### Verifikasi secrets berhasil disimpan:

```bash
ACCESS_TOKEN=$(printenv SUPABASE_ACCESS_TOKEN)
curl -s "https://api.supabase.com/v1/projects/mreqldvlkkedcgyxcaon/secrets" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" | node -e "
const d = require('fs').readFileSync('/dev/stdin','utf8');
console.log(JSON.parse(d).map(s => s.name));
"
```

Harus terlihat `SMTP_USER` dan `SMTP_PASS` dalam daftar.

### ⚠️ WAJIB: Deploy Edge Functions dengan `--no-verify-jwt`

Semua Edge Function di project ini handle JWT sendiri — **SELALU** pakai flag ini:

```bash
cd /home/runner/workspace/artifacts/ivalora-gadget
SUPABASE_ACCESS_TOKEN=$(printenv SUPABASE_ACCESS_TOKEN) npx supabase@latest functions deploy <nama-fungsi> \
  --project-ref mreqldvlkkedcgyxcaon \
  --no-verify-jwt
```

Tanpa flag ini → Supabase gateway reject semua request dengan `{"code":401,"message":"Invalid JWT"}` → muncul sebagai "Edge Function returned a non-2xx status code" di UI.

**Fungsi yang sudah di-deploy ulang (2026-04-09):**
- `send-login-otp` ✅
- `verify-login-otp` ✅

---

### Daftar secrets yang sudah dikonfigurasi di Supabase:
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`
- `SMTP_USER` = `bliaditdev@gmail.com`, `SMTP_PASS` = (App Password Gmail)
- `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY`, `DOKU_ENV`, `DOKU_API_KEY`, `DOKU_PRIVATE_KEY`
- `DOKU_PROD_CLIENT_ID`, `DOKU_PROD_SECRET_KEY`, `DOKU_PROD_PRIVATE_KEY`
- `GMAIL_USER`, `GMAIL_APP_PASSWORD` (alias lama)

> ⚠️ **Catatan koneksi langsung (psql):** Replit tidak bisa konek langsung ke `db.xxx.supabase.co:5432` karena IPv6 blocked. Gunakan REST API dengan service role key sebagai alternatif.

---

## 🔄 Cara Push ke GitHub (portodit/IVALORA-GADGET)

> Jangan pakai `git push` biasa — ini akan push seluruh monorepo Replit ke GitHub.
> Selalu gunakan script di bawah yang sudah aman dan filter file yang dilarang.

### Setup sekali (sudah dikonfigurasi):
- Git user: `bliaditdev` / `bliaditdev@gmail.com` — di `/run/replit/user/57276840/.config/git/config`
- `GITHUB_TOKEN` tersimpan di Replit Secrets
- Credential store di `~/.git-credentials`

### Cara push perubahan frontend ke GitHub:

```bash
cd /home/runner/workspace/artifacts/ivalora-gadget
GITHUB_TOKEN=$(printenv GITHUB_TOKEN) node scripts/github/push-to-github.mjs "feat: deskripsi perubahan"
```

Script ini otomatis:
- ✅ Hanya push file yang diizinkan (src/, public/, supabase/, docs/)
- ❌ Skip semua file terlarang (src/index.css, package.json, vite.config.ts, tsconfig*.json, dll)
- ❌ Skip folder artifacts/, node_modules/, dist/

### Jika git user kembali ke Replit identity setelah restart:

```bash
# Re-edit file ini:
nano /run/replit/user/57276840/.config/git/config
# Ganti email ke: bliaditdev@gmail.com
# Ganti name ke: bliaditdev
```

---

## 📁 File yang TIDAK BOLEH di-commit ke GitHub

Lihat [`NO-COMMIT-FILES.md`](./NO-COMMIT-FILES.md) untuk daftar lengkap.

Ringkasan file yang berubah saat setup Replit dan **JANGAN di-push**:
- `vite.config.ts`
- `package.json`
- `postcss.config.cjs`
- `src/index.css`
- `artifacts/` (seluruh folder)
- `.replit-artifact/`
