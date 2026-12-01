# [REPLIT] OTP Confirmation UI — Redesign + ResendButton Component

**Tanggal:** 2026-04-03
**Type:** TASK — Frontend only (no DB/RLS/Edge Function changes)
**File yang berubah:** `src/pages/auth/AdminLoginPage.tsx`, `src/components/ui/resend-button.tsx`, `src/assets/ilust-otp-confirm.png`

---

## Latar Belakang

UI halaman konfirmasi OTP (`/admin/login` step 2) dievaluasi dan ditemukan beberapa masalah:
- Tombol "Kirim Ulang Kode" menggunakan raw `<button>` custom, tidak pakai design system
- Countdown timer tidak jelas — hanya teks inline `(60s)` di dalam button
- Tombol "Kembali ke Login" menggunakan `variant="outline"` full-width, harusnya button teks
- Hero panel kiri masih pakai foto storefront, tidak relevan untuk konteks OTP
- Layout dan spacing terasa tidak konsisten

---

## Perubahan yang Dilakukan

### 1. `src/components/ui/resend-button.tsx` — Component Baru

Component reusable untuk pattern resend + countdown:
- Tombol "Kirim Ulang Kode" pakai `<Button variant="outline" size="sm">` ✅
- Countdown terpisah di baris bawah: **"Tunggu 45s lagi untuk kirim ulang"** ✅
- Disabled otomatis saat cooldown masih berjalan ✅
- Bisa dipakai di halaman OTP lain atau email verification

```tsx
import { ResendButton } from "@/components/ui/resend-button";

<ResendButton
  cooldown={resendCooldown}   // detik tersisa (0 = bisa kirim)
  onResend={handleResendOtp}
/>
```

### 2. `src/pages/auth/AdminLoginPage.tsx` — OTP View Diperbarui

**Hero panel kiri (OTP step):**
- Tidak lagi pakai foto storefront
- Pakai background gelap (`bg-neutral-900`) + ilustrasi keamanan OTP
- Ilustrasi: `src/assets/ilust-otp-confirm.png`

**Form kanan:**
- Header: `<Label>` + `<H2>` konsisten dengan login form
- Email display: `<BodySm>` + `<BodyMd as="span">` design system
- Tombol verify: tetap `<Button>` full-width ✅
- Divider `——— atau ———` antara verify dan resend
- Resend: `<ResendButton>` component baru ✅
- Kode berlaku: `<Caption>` ✅
- Kembali ke Login: `<Button variant="link">` center — bukan outline ✅

### 3. `src/assets/ilust-otp-confirm.png` — Asset Baru

Ilustrasi dark-themed untuk hero panel OTP step.

---

## Action untuk Replit

**Tidak ada action yang diperlukan.**
Semua perubahan hanya di `src/` — Replit cukup pull latest dari GitHub.

---

## Checklist

- [x] `ResendButton` component dibuat di `src/components/ui/`
- [x] OTP hero panel diganti ke ilustrasi + dark background
- [x] Countdown jelas dan terpisah dari button
- [x] "Kembali ke Login" jadi `Button variant="link"`
- [x] TypeScript check bersih
- [x] Commit ke GitHub
