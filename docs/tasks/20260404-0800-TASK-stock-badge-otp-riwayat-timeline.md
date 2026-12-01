# [TASK] Stock Badge Opacity Style + OTP Fix + Vertical Timeline Riwayat Unit

**Commit refs:** `740f2b2`, `2e25acb`
**Files changed:**
- `src/pages/admin/produk/StockProductsPage.tsx`
- `src/pages/auth/AdminLoginPage.tsx`
- `src/components/admin/produk/UnitDetailDrawer.tsx`

---

## 1. StockBadgeQty — Opacity-based Colors (StockProductsPage)

Komponen `StockBadgeQty` (badge stok khusus aksesoris) diganti dari warna flat ke opacity-based modern style:

| State | Before | After |
|---|---|---|
| qty = 0 | `bg-red-50 text-red-600 border-red-200` | `bg-red-500/10 text-red-600 border-red-500/20` |
| qty low | `bg-yellow-50 text-yellow-700 border-yellow-200` | `bg-yellow-500/10 text-yellow-600 border-yellow-500/20` |
| qty ok | `bg-emerald-50 text-emerald-700 border-emerald-200` | `bg-emerald-500/10 text-emerald-700 border-emerald-500/20` |

---

## 2. AdminLoginPage — OTP Container & Heading

- OTP container diperlebar: `max-w-sm` → `max-w-md`
- Heading OTP dijadikan 1 baris: tambah `whitespace-nowrap` pada `<H2>`
- Tujuan: heading "Verifikasi Kode OTP" tidak wrap ke 2 baris

```tsx
// Sebelum
<div className="... max-w-sm ...">
  <H2 className="tracking-tight">Verifikasi Kode OTP</H2>

// Sesudah
<div className="... max-w-md ...">
  <H2 className="tracking-tight whitespace-nowrap">Verifikasi Kode OTP</H2>
```

---

## 3. UnitDetailDrawer — Vertical Timeline Riwayat Unit

Bagian **Riwayat Unit** di dalam drawer detail stok produk diganti dari card list ke **vertical timeline** modern.

### Struktur timeline:
- Garis vertikal absolut di kiri: `absolute left-[15px] top-6 bottom-6 w-px bg-border`
- Tiap log entry punya dot di tengah-tengah card (bukan di pojok atas)
- Log diurutkan **terbaru di atas** (`[...logs].reverse()`)
- Entry paling bawah = "Unit Masuk Stok" dengan dot lebih besar + icon `ArrowDownToLine`

### Dot regular (tiap log):
```tsx
<div className="w-[31px] flex items-center justify-center self-center shrink-0">
  <div className="w-3 h-3 rounded-full bg-background border-2 border-primary/60 ring-4 ring-background" />
</div>
```

### Dot entry (paling bawah — Unit Masuk Stok):
```tsx
<div className="w-[31px] flex items-center justify-center self-center shrink-0">
  <div className="w-4 h-4 rounded-full bg-primary ring-4 ring-background flex items-center justify-center">
    <ArrowDownToLine className="w-2.5 h-2.5 text-primary-foreground" />
  </div>
</div>
```

> **Penting:** dot harus `self-center` agar selalu di tengah vertikal card, bukan di pojok atas.
