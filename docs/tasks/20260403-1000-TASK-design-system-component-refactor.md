# [REPLIT → REPLIT] Design System — Component Refactor & Auth Page Migration

**Tanggal:** 2026-04-03
**Type:** TASK (informational — no DB/RLS changes required)
**Status:** Done di Replit, Replit perlu pull latest

---

## Ringkasan

Replit telah melakukan refactor besar pada design system IVALORA:
- Semua token CSS (typography, motion, layout, breakpoints) sudah ada di `src/index.css`
- Semua token sekarang punya **React component** yang bisa diimport langsung
- Dua halaman auth (AdminLoginPage + AdminRegisterPage) sudah dimigrate pakai component design system

**Tidak ada perubahan DB, RLS, atau Edge Functions.**

---

## File Baru — Components UI (`src/components/ui/`)

| File | Fungsi |
|---|---|
| `typography.tsx` | `H1`–`H6`, `DisplayXl/Lg`, `Lead`, `BodyLg/Md/Sm`, `Paragraph`, `Caption`, `Label`, `Micro` |
| `layout.tsx` | `Container`, `Stack`, `Row`, `Grid`, `PageWrapper`, `Section`, `Divider` |
| `motion.tsx` | `FadeIn`, `SlideUp`, `SlideDown`, `ScaleIn`, `HoverLift`, `Press` |
| `form-alert.tsx` | `FormAlert` — error/warning/success/info box di dalam form |
| `otp-input.tsx` | `OtpInput` — 6-digit input dengan auto-focus, backspace nav, paste support |
| `password-input.tsx` | `PasswordInput` — Input password + toggle show/hide |

---

## File Baru — Shared Components (`src/components/shared/`)

| File | Fungsi |
|---|---|
| `AuthLayout.tsx` | Two-panel layout: image kiri + form kanan (responsive) |
| `AuthHeroPanel.tsx` | Panel kiri auth: bg image, gradient, logo, hero text, extra content |
| `AuthFooter.tsx` | Footer copyright auth pages — responsive mobile/desktop |
| `SuccessScreen.tsx` | Layar sukses: icon check + title + description + action |
| `StatCard.tsx` | Dashboard stat card dengan label, value, sub, icon, color |
| `FilterBar.tsx` | Search + filter chips + export + add button pattern |
| `ProductCard.tsx` | Grid card & horizontal card untuk katalog customer |
| `PriceDisplay.tsx` | Harga + coret + badge diskon |
| `OrderTimeline.tsx` | Progress steps order tracking |
| `CartItem.tsx` | Item keranjang dengan qty control |
| `TrustBadge.tsx` | Trust badges untuk landing page |

---

## File Diperbarui

| File | Perubahan |
|---|---|
| `src/index.css` | Tambah typography scale responsive (H1–H6), motion tokens, motion utilities, breakpoint tokens |
| `index.html` | Poppins weight 800 ditambahkan |
| `src/components/shared/index.ts` | Export semua component baru |
| `src/pages/admin/DesignSystemPage.tsx` | Tambah section: Breakpoints, Grid & Layout, Motion & Animation. Typography scale diperbarui H1–H6 + responsive |
| `src/pages/auth/AdminLoginPage.tsx` | Full migrate ke design system: AuthLayout, AuthHeroPanel, AuthFooter, FormAlert, OtpInput, Label, H2, BodySm, Caption |
| `src/pages/auth/AdminRegisterPage.tsx` | Full migrate ke design system: + PasswordInput, SuccessScreen, RegistrationSteps |

---

## Cara Import (untuk Replit)

Semua component bisa diimport dari satu tempat:

```tsx
import {
  H1, H2, BodyMd, Caption, Label,
  Container, Grid, Stack,
  FadeIn, SlideUp,
  StatCard, FilterBar, ProductCard,
  AuthLayout, AuthHeroPanel, AuthFooter,
  FormAlert, OtpInput, PasswordInput,
} from "@/components/shared";
```

---

## Action untuk Replit

1. **Pull latest dari GitHub** — semua perubahan ada di `src/`
2. **Tidak perlu apply ke Supabase** — tidak ada perubahan DB/RLS/Edge Functions
3. Untuk halaman auth lain (ForgotPassword, ResetPassword, CustomerLogin, dll) → **bisa langsung pakai `AuthLayout`, `AuthHeroPanel`, `AuthFooter`** yang sudah ada
