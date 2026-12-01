# Catatan Setup OTP Login Admin

> Dibuat: 2026-04-09
> Status: ✅ Sudah berfungsi

---

## Cara Kerja OTP Login

1. User masukkan email + password → Supabase Auth verifikasi credentials
2. Jika valid → frontend panggil Edge Function `send-login-otp` → generate OTP 6 digit → simpan di `user_metadata` → kirim via Gmail SMTP
3. User masukkan OTP → frontend panggil Edge Function `verify-login-otp` → validasi OTP & expiry → login sukses

---

## Konfigurasi yang Sudah Dilakukan

### 1. Gmail SMTP Secrets (di Supabase Edge Function Secrets)

| Secret | Nilai |
|--------|-------|
| `SMTP_USER` | `bliaditdev@gmail.com` |
| `SMTP_PASS` | Gmail App Password (16 digit) |
| `GMAIL_USER` | `bliaditdev@gmail.com` (alias lama, juga di-set) |
| `GMAIL_APP_PASSWORD` | Gmail App Password (alias lama) |

> App Password dibuat di: [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
> Pilih Mail → Other → "Ivalora" → Generate

### 2. Cara Set/Update Secrets ke Supabase

```bash
ACCESS_TOKEN=$(printenv SUPABASE_ACCESS_TOKEN)
curl -s -X POST \
  "https://api.supabase.com/v1/projects/mreqldvlkkedcgyxcaon/secrets" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '[
    {"name": "SMTP_USER", "value": "EMAIL@gmail.com"},
    {"name": "SMTP_PASS", "value": "apppassword16digit"},
    {"name": "GMAIL_USER", "value": "EMAIL@gmail.com"},
    {"name": "GMAIL_APP_PASSWORD", "value": "apppassword16digit"}
  ]'
```

### 3. Deploy Edge Functions (WAJIB `--no-verify-jwt`)

> ⚠️ Fungsi handle JWT sendiri — tanpa flag ini gateway Supabase reject semua request.

```bash
cd /home/runner/workspace/artifacts/ivalora-gadget

SUPABASE_ACCESS_TOKEN=$(printenv SUPABASE_ACCESS_TOKEN) npx supabase@latest functions deploy send-login-otp \
  --project-ref mreqldvlkkedcgyxcaon \
  --no-verify-jwt

SUPABASE_ACCESS_TOKEN=$(printenv SUPABASE_ACCESS_TOKEN) npx supabase@latest functions deploy verify-login-otp \
  --project-ref mreqldvlkkedcgyxcaon \
  --no-verify-jwt
```

---

## Troubleshooting

| Error di UI | Penyebab | Solusi |
|-------------|----------|--------|
| "Edge Function returned a non-2xx status code" | Fungsi di-deploy **tanpa** `--no-verify-jwt` | Deploy ulang dengan flag tersebut (lihat di atas) |
| "Edge Function returned a non-2xx status code" (setelah deploy ulang) | `SMTP_USER`/`SMTP_PASS` belum di-set atau salah | Set ulang secrets via curl, lalu test lagi |
| OTP tidak masuk email | Gmail App Password tidak valid / direvoke | Buat App Password baru di Google Account |
| "Invalid API key" saat login | Anon key salah | Update `VITE_SUPABASE_PUBLISHABLE_KEY` di `.env` dan Replit env vars |

---

## Test Manual dari Replit

```bash
# 1. Login untuk dapat token
ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
curl -s -X POST "https://mreqldvlkkedcgyxcaon.supabase.co/auth/v1/token?grant_type=password" \
  -H "apikey: ${ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"email":"bliaditdev@gmail.com","password":"admin123"}' \
  > /tmp/auth.json

# 2. Panggil send-login-otp
TOKEN=$(cat /tmp/auth.json | node -e "process.stdout.write(JSON.parse(require('fs').readFileSync('/dev/stdin','utf8')).access_token)")
USER_ID=$(cat /tmp/auth.json | node -e "process.stdout.write(JSON.parse(require('fs').readFileSync('/dev/stdin','utf8')).user.id)")
curl -s -X POST "https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/send-login-otp" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"user_id\":\"${USER_ID}\",\"email\":\"bliaditdev@gmail.com\"}"
# Harus return: {"success":true,"message":"OTP sent"}
```

---

## Source Code Edge Functions

- `supabase/functions/send-login-otp/index.ts` — generate & kirim OTP via SMTP Gmail
- `supabase/functions/verify-login-otp/index.ts` — verifikasi OTP dari user_metadata
