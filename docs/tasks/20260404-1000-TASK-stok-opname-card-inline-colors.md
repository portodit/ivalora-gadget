# [TASK] StokOpname — Store Opening & Store Closing Card Colors

**Commit refs:** `446a813`
**Files changed:**
- `src/pages/admin/produk/StokOpnamePage.tsx`

---

## Context

Card Store Opening dan Store Closing tampil hanya ketika **kedua** sesi (opening DAN closing) belum ada hari ini. Card ini menampilkan ilustrasi matahari/bulan di pojok kanan.

---

## PENTING: Jangan Pakai Tailwind Color Classes untuk Card Ini

Tailwind v4 tidak meresolve class warna seperti `bg-amber-50`, `text-amber-700`, `bg-gray-50` dengan benar di setup ini. **Wajib pakai `style={{}}` inline dengan hex value langsung.**

---

## Store Opening Card

```tsx
{/* Wrapper card */}
<div
  className="rounded-2xl border overflow-hidden relative"
  style={{ backgroundColor: '#fffbeb', borderColor: '#fde68a' }}
>
  {/* Icon wrapper */}
  <div
    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
    style={{ backgroundColor: '#fef3c7' }}
  >
    <CalendarClock className="w-5 h-5" style={{ color: '#d97706' }} />
  </div>

  {/* Title */}
  <p className="text-xl font-semibold uppercase tracking-tight leading-none"
     style={{ color: '#111827' }}>Store Opening</p>

  {/* Subtitle */}
  <p className="text-sm font-medium" style={{ color: '#b45309' }}>Belum ada sesi hari ini</p>

  {/* Description */}
  <p className="text-xs" style={{ color: '#6b7280' }}>Mulai sesi untuk verifikasi stok awal hari.</p>

  {/* Button */}
  <button
    className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors shadow-sm"
    style={{ backgroundColor: '#ffffff', borderWidth: 1, borderStyle: 'solid', borderColor: '#e5e7eb', color: '#111827' }}
  >
    <Plus className="w-4 h-4" /> Buat Sesi Opening
  </button>
</div>
```

---

## Store Closing Card

```tsx
{/* Wrapper card */}
<div
  className="rounded-2xl border overflow-hidden relative"
  style={{ backgroundColor: '#f9fafb', borderColor: '#e5e7eb' }}
>
  {/* Icon wrapper */}
  <div
    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
    style={{ backgroundColor: '#e5e7eb' }}
  >
    <Lock className="w-5 h-5" style={{ color: '#6b7280' }} />
  </div>

  {/* Title */}
  <p className="text-xl font-semibold uppercase tracking-tight leading-none"
     style={{ color: '#111827' }}>Store Closing</p>

  {/* Subtitle */}
  <p className="text-sm font-medium" style={{ color: '#6b7280' }}>Belum ada sesi hari ini</p>

  {/* Description */}
  <p className="text-xs" style={{ color: '#9ca3af' }}>Lakukan sesi closing sebelum toko tutup.</p>

  {/* Button */}
  <button
    className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors shadow-sm"
    style={{ backgroundColor: '#ffffff', borderWidth: 1, borderStyle: 'solid', borderColor: '#e5e7eb', color: '#111827' }}
  >
    <Plus className="w-4 h-4" /> Buat Sesi Closing
  </button>
</div>
```

---

## Color Reference

| Elemen | Opening | Closing |
|---|---|---|
| Card background | `#fffbeb` (kuning muda) | `#f9fafb` (abu terang) |
| Card border | `#fde68a` | `#e5e7eb` |
| Icon background | `#fef3c7` | `#e5e7eb` |
| Icon color | `#d97706` (amber) | `#6b7280` (abu) |
| Title | `#111827` (hitam) | `#111827` (hitam) |
| Subtitle | `#b45309` (amber gelap) | `#6b7280` (abu) |
| Description | `#6b7280` | `#9ca3af` (abu muda) |
| Button text | `#111827` | `#111827` |
