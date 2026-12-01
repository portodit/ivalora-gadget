# [REPLIT] OTP UI — Icon Replace, Center Header, localStorage Persist

**Tanggal:** 2026-04-03
**Type:** TASK — Frontend only (no DB/RLS/Edge Function changes)
**File yang berubah:** `src/pages/auth/AdminLoginPage.tsx`

---

## Latar Belakang

Tiga perbaikan lanjutan pada halaman konfirmasi OTP setelah review visual:

1. Ilustrasi PNG diganti — asset gambar terlalu berat dan kurang konsisten dengan design system
2. Header OTP tidak rata tengah padahal shield icon di atasnya rata tengah
3. sessionStorage menyebabkan halaman kembali ke login saat browser ditutup dan dibuka kembali

---

## Perubahan yang Dilakukan

### 1. Replace Ilustrasi → ShieldCheck Icon Badge

Sebelumnya: `<img src={ilustOtp} ... className="w-48 h-48" />`

Sesudahnya: badge hitam 80×80 rounded dengan lucide `ShieldCheck` — tidak butuh asset gambar, konsisten dengan design system.

```tsx
<div className="w-20 h-20 rounded-2xl bg-foreground flex items-center justify-center shadow-lg">
  <ShieldCheck className="w-10 h-10 text-background" strokeWidth={1.5} />
</div>
```

Import `ilust-otp-confirm.png` dihapus dari file.

### 2. Header OTP Rata Tengah

Tambah `text-center` pada wrapper header:

```tsx
<div className="space-y-1 text-center">
  <Label>Verifikasi OTP</Label>
  <H2 className="tracking-tight">Masukkan kode konfirmasi</H2>
  <BodySm ...>Kode 6 digit telah dikirim ke ...</BodySm>
</div>
```

### 3. sessionStorage → localStorage

`sessionStorage` dihapus saat tab/browser ditutup sehingga user dikembalikan ke halaman login meski kode OTP masih berlaku.

Diganti ke `localStorage` — expiry tetap 5 menit via timestamp `ts`. Behavior:
- Reload / close-reopen browser dalam < 5 menit → tetap di halaman konfirmasi OTP
- Lewat 5 menit → key dihapus otomatis, kembali ke login

---

## Action untuk Replit

**Tidak ada action yang diperlukan.**
Semua perubahan hanya di `src/` — Replit cukup pull latest dari GitHub.

---

## Checklist

- [x] Ilustrasi PNG dihapus, diganti ShieldCheck icon badge
- [x] Import `ilust-otp-confirm.png` dihapus dari `AdminLoginPage.tsx`
- [x] Header OTP rata tengah (`text-center`)
- [x] `sessionStorage` diganti `localStorage` untuk `OTP_STEP_KEY`
- [x] TypeScript check bersih
- [x] Commit ke GitHub
