# [REPLIT] OTP UI — Session Persist + UI Polish

**Tanggal:** 2026-04-03
**Type:** TASK — Frontend only (no DB/RLS/Edge Function changes)
**File yang berubah:** `src/pages/auth/AdminLoginPage.tsx`

---

## Latar Belakang

Setelah redesign ResendButton, ditemukan 3 masalah lanjutan pada OTP view:
1. Reload browser mengembalikan user ke halaman login padahal kode OTP masih berlaku
2. Divider `——— atau ———` di antara tombol Verifikasi dan Kirim Ulang tidak perlu ada
3. Teks "Kode berlaku selama 5 menit" terlalu kecil (`Caption`) dan tidak stylis — perlu Clock icon + BodySm

---

## Perubahan yang Dilakukan

### 1. sessionStorage Persistence

OTP step sekarang disimpan ke `sessionStorage` saat kode dikirim dan dibersihkan saat:
- User berhasil verifikasi dan navigasi ke dashboard
- User klik "← Kembali ke Login"

Key: `ivalora_otp_step` → `{ userId, email, ts }`
Expiry: 5 menit (sesuai masa berlaku kode OTP)

Saat mount, `useEffect` membaca sessionStorage:
- Jika data masih valid → restore `otpStep`, `otpUserId`, `otpEmail`, sisa cooldown
- Jika sudah expired → clear key

### 2. Hapus Divider

Baris `——— atau ———` dihapus dari OTP view. Tidak diperlukan — layout sudah cukup jelas.

### 3. Restyle "Kode berlaku"

Sebelumnya: `<Caption>Kode berlaku selama 5 menit</Caption>` (terlalu kecil)

Sesudahnya:
```tsx
<div className="flex items-center justify-center gap-1.5 text-muted-foreground">
  <Clock className="w-4 h-4 shrink-0" />
  <BodySm>
    Kode berlaku selama <span className="font-semibold text-foreground">5 menit</span>
  </BodySm>
</div>
```

---

## Action untuk Replit

**Tidak ada action yang diperlukan.**
Semua perubahan hanya di `src/` — Replit cukup pull latest dari GitHub.

---

## Checklist

- [x] sessionStorage restore di `useEffect` mount
- [x] `saveOtpStep()` dipanggil di `onSubmit` setelah `setOtpStep(true)`
- [x] `clearOtpStep()` dipanggil di back button handler
- [x] `clearOtpStep()` dipanggil di `proceedAfterOtp` sebelum `navigate`
- [x] Divider dihapus
- [x] "Kode berlaku" direstyle dengan Clock icon + BodySm
- [x] TypeScript check bersih
- [x] Commit ke GitHub
