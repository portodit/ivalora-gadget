# [INFO] Catatan Konfigurasi OTP Login — Sudah Diperbaiki dari Replit

> Tanggal: 2026-04-09
> Dikerjakan oleh: Replit
> Tipe: INFO (bukan task — tidak perlu action dari Replit kecuali ada perubahan fungsi)

---

## Apa yang Terjadi

Edge Function `send-login-otp` dan `verify-login-otp` gagal dengan error:
> "Edge Function returned a non-2xx status code"

**Root cause:** Kedua fungsi di-deploy **tanpa** flag `--no-verify-jwt`.
Supabase gateway menolak semua request (401 Invalid JWT) sebelum masuk ke kode fungsi,
padahal kedua fungsi sudah handle verifikasi JWT sendiri secara internal.

---

## Yang Sudah Diperbaiki dari Replit

1. ✅ Di-deploy ulang `send-login-otp` dengan `--no-verify-jwt`
2. ✅ Di-deploy ulang `verify-login-otp` dengan `--no-verify-jwt`
3. ✅ Set secrets `SMTP_USER` + `SMTP_PASS` di Supabase (Gmail SMTP)
4. ✅ Login OTP sudah berfungsi normal

---

## Aturan Penting untuk Replit

> ⚠️ **Jika Replit perlu deploy ulang / update `send-login-otp` atau `verify-login-otp`:**
> **WAJIB** selalu gunakan flag `--no-verify-jwt`

```bash
npx supabase functions deploy send-login-otp --no-verify-jwt
npx supabase functions deploy verify-login-otp --no-verify-jwt
```

**Jangan deploy tanpa flag ini** — akan langsung break login OTP di seluruh admin panel.

---

## Konfigurasi Secrets yang Dipakai Fungsi

| Secret | Fungsi |
|--------|--------|
| `SMTP_USER` | Alamat Gmail pengirim OTP |
| `SMTP_PASS` | App Password Gmail (16 digit, bukan password biasa) |
| `SUPABASE_URL` | Auto-injected by Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Auto-injected by Supabase |

> ⚠️ `SMTP_PASS` adalah **Gmail App Password**, bukan password akun Gmail.
> Dibuat di: [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
> Jika App Password direvoke/dihapus → OTP tidak terkirim → login admin break.

---

## Alur OTP (untuk referensi jika ada perubahan logika)

```
[Browser] POST /auth/v1/token (email+password)
    → Supabase Auth verifikasi
    → Dapat access_token

[Browser] POST /functions/v1/send-login-otp {user_id, email}
    → Fungsi: validasi token via supabase.auth.getUser()
    → Generate OTP 6 digit
    → Simpan di user_metadata: {login_otp, login_otp_expires}
    → Update last_resend_at di user_profiles
    → Kirim email OTP via denomailer (Gmail SMTP port 465)

[Browser] POST /functions/v1/verify-login-otp {user_id, otp}
    → Fungsi: validasi token via supabase.auth.getUser()
    → Ambil login_otp & login_otp_expires dari user_metadata
    → Cek OTP cocok & belum expired (5 menit)
    → Clear OTP dari metadata
    → Return sukses → browser lanjut ke dashboard
```

---

## Tidak Ada Perubahan yang Perlu Dilakukan Replit

Konfigurasi sudah stabil. Brief ini hanya untuk dokumentasi dan referensi jika di masa depan ada update pada fungsi OTP.
