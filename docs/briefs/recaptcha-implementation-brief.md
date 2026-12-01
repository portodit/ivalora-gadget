# IVALORA GADGET — Brief Implementasi reCAPTCHA

**Tujuan:**
Mengamankan endpoint publik dari serangan bot, *brute-force*, *spam* (pembuatan akun palsu), dan *card testing* pada halaman e-commerce dan autentikasi.

**Tipe reCAPTCHA yang disarankan:** Google reCAPTCHA v3 (Invisible/Score-based).

## 1. Persiapan Environment Variables (ENV)

Sistem membutuhkan dua key dari Google reCAPTCHA:
1. `VITE_RECAPTCHA_SITE_KEY` (Publik, dimasukkan ke `.env` lokal frontend)
2. `RECAPTCHA_SECRET_KEY` (Rahasia, dimasukkan ke Supabase Edge Functions Secrets)

## 2. Cakupan Implementasi (Scope of Work)

### A. Frontend (React / Vite)
Kita akan menggunakan library seperti `react-google-recaptcha-v3` untuk men-generate token reCAPTCHA secara *invisible* saat user melakukan aksi krusial.

**Lokasi yang akan diinjeksi token reCAPTCHA:**
1. `src/pages/auth/CustomerLoginPage.tsx` (Login Customer)
2. `src/pages/auth/CustomerRegisterPage.tsx` (Registrasi Customer)
3. `src/pages/auth/AdminLoginPage.tsx` (Login Admin/Karyawan)
4. `src/pages/auth/ForgotPasswordPage.tsx` (Lupa Password)
5. `src/pages/customer/shop/CheckoutPage.tsx` (Checkout Pembayaran)

**Mekanisme:**
Setiap kali tombol *Submit* (Login/Daftar/Checkout) ditekan, frontend akan meminta token dari Google, lalu mengirim token tersebut bersamaan dengan data form ke backend/Supabase.

### B. Backend (Supabase Edge Functions)
Kita akan membuat/memodifikasi Edge Function untuk bertugas memvalidasi token yang dikirim frontend langsung ke server Google. Jika validasinya gagal (skor terlalu rendah atau token *expired/invalid*), proses akan langsung ditolak (HTTP 403 Forbidden).

**Endpoint yang akan dilindungi:**
1. `supabase/functions/verify-login-otp` (Validasi login dan OTP)
2. `supabase/functions/send-login-otp` (Mencegah *SMS/Email bombing*)
3. `supabase/functions/doku-create-checkout` (Mencegah *spam* tagihan DOKU)
4. Modifikasi Auth standar Supabase (jika memungkinkan via Trigger/Hook, atau kita arahkan logika Auth publik melewati Edge Function terlebih dahulu).

## 3. Tahapan Pengerjaan (Langkah demi Langkah)

1. **Setup Awal:** 
   - User memberikan *Site Key* dan *Secret Key*.
   - AI memasukkan *Secret Key* ke Supabase via command `supabase secrets set RECAPTCHA_SECRET_KEY=xxx`.
   - Mengisi `.env` lokal dengan *Site Key*.
2. **Instalasi Dependency Frontend:** 
   - Menjalankan `npm install react-google-recaptcha-v3` (atau library yang sejenis).
3. **Pembuatan Middleware/Helper di Backend:** 
   - Membuat *helper function* di dalam Edge Functions untuk memverifikasi token ke API Google (`https://www.google.com/recaptcha/api/siteverify`).
4. **Implementasi Bertahap:** 
   - Dimulai dari modul **Login Customer** terlebih dahulu sebagai *Proof of Concept* (PoC).
   - Diuji di lokal. Jika berhasil memblokir bot dan mengizinkan manusia, dilanjutkan ke semua endpoint di Scope B.
5. **Deployment:** 
   - Melakukan `supabase functions deploy` untuk semua Edge Function yang dimodifikasi.
   - Build ulang frontend jika diperlukan.

---
*Dokumen ini dibuat secara otomatis oleh Gemini CLI (Ivalora Project Manager).*
