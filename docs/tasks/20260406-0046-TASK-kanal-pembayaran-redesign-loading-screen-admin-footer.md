# TASK: KanalPembayaran Redesign + LoadingScreen + AdminFooter

**Tanggal:** 2026-04-06  
**Commits:**
- [`ee830cb`](https://github.com/portodit/ivalora-gadget/commit/ee830cb) — KanalPembayaran redesign + AdminFooter design system
- [`86b484b`](https://github.com/portodit/ivalora-gadget/commit/86b484b) — AdminFooter bg putih, teks foreground
- [`89c2947`](https://github.com/portodit/ivalora-gadget/commit/89c2947) — Branch selector pindah ke header, pakai Popover+Command
- [`9f73fb3`](https://github.com/portodit/ivalora-gadget/commit/9f73fb3) — Fix error cmdk, ganti ke searchable dropdown manual
- [`00612ad`](https://github.com/portodit/ivalora-gadget/commit/00612ad) — LoadingScreen ring tebal, teks di bawah asset
- [`69e220b`](https://github.com/portodit/ivalora-gadget/commit/69e220b) — LoadingScreen light bg + black logo
- [`36aad1f`](https://github.com/portodit/ivalora-gadget/commit/36aad1f) — LoadingScreen pertama kali dibuat

---

## File yang Diubah

| File | Status | Keterangan |
|---|---|---|
| `src/pages/admin/transaksi/KanalPembayaranPage.tsx` | Modified | Redesign penuh |
| `src/components/shared/AdminFooter.tsx` | **Baru** | Design system component |
| `src/components/shared/index.ts` | Modified | Export AdminFooter + LoadingScreen |
| `src/components/shared/LoadingScreen.tsx` | **Baru** | Animated splash screen |
| `src/components/auth/ProtectedRoute.tsx` | Modified | Pakai LoadingScreen |
| `src/index.css` | Modified | Keyframes animasi loading |

---

## 1. KanalPembayaranPage — Redesign UI

### Perubahan

| Sebelum | Sesudah |
|---|---|
| Header manual `<h1>` | `PageHeader` component |
| Branch selector manual dropdown | Searchable dropdown inline (no external deps) |
| Branch selector posisi terpisah di bawah header | **Sejajar dengan tombol Tambah Metode** (kanan header) |
| Info box: `bg-blue-50` biru | `bg-orange-50 border-orange-200 text-orange-800` (orange) |
| Group header: icon kecil, teks muted | Icon berwarna per tipe + nama bold + jumlah metode |
| Method card: border tipis, teks muted | `border-2`, `font-bold`, badge Aktif hijau/abu |
| Modal: label `font-medium` | Label `uppercase tracking-wide font-bold` |
| Tidak ada footer | `AdminFooter` fixed bottom |

### Branch Selector Searchable

```
[ 📍 Nama Cabang ▾ ]   [ + Tambah Metode ]

Saat dibuka:
┌─────────────────────┐
│ 🔍 Cari cabang...   │
├─────────────────────┤
│ ✓ Cabang Utama      │  ← selected (bg hitam)
│   Cabang Surabaya 2 │
│   Cabang Malang     │
└─────────────────────┘
```

- Filter real-time by name atau code
- `autoFocus` saat dropdown buka
- Close on outside click
- Tidak menggunakan `cmdk` (package tidak tersedia di project ini)

### Warna Badge per Tipe Pembayaran

| Tipe | Warna |
|---|---|
| Tunai | `bg-emerald-100 text-emerald-700` |
| Transfer Bank | `bg-blue-100 text-blue-700` |
| E-Wallet | `bg-violet-100 text-violet-700` |
| Lainnya (QRIS) | `bg-zinc-100 text-zinc-700` |

---

## 2. AdminFooter — Design System Baru

**File:** `src/components/shared/AdminFooter.tsx`

```tsx
<AdminFooter />
```

- `fixed bottom-0 left-0 right-0 z-40 md:left-[72px]`
- `bg-background border-t border-border` (putih, border tipis)
- Teks `font-semibold text-foreground` (hitam)
- Desktop: 1 baris · Mobile: 2 baris
- Copy: `© 2026 · IVALORA RETAIL MANAGEMENT SYSTEM · Made with ❤️ by IVALORA GADGET IT DEV`
- Daftarkan di `shared/index.ts`

> **Cara pakai:** Tambah `<AdminFooter />` di dalam page + `pb-16` pada konten agar tidak tertutup.

---

## 3. LoadingScreen — Animated Splash

**File:** `src/components/shared/LoadingScreen.tsx`

Dipakai di `ProtectedRoute.tsx` saat `isLoading = true`.

**Animasi (keyframes di `src/index.css`):**

| Fase | Animasi |
|---|---|
| 0–30% | Logo muncul besar (scale 1.6) |
| 30–100% | Logo zoom-out ke scale 0.7 ("mundur ke belakang") |
| 40–100% | Ring spinner muncul + berputar |
| 60–100% | Teks IVALORA + tagline fade in |

**Visual:**
- Background: `bg-white`
- Ring: `w-36 h-36`, border `5px`, arc hitam
- Logo: inline SVG `fill="black"`, `w-16 h-16`
- Teks: `IVALORA` (text-2xl bold) + `Gadget Store` (xs semibold zinc-400)
- Tagline: "iPhone terpercaya di Surabaya 🍎"
- 3 dots bouncing di bawah

---

## Catatan untuk Replit

1. **Jangan install `cmdk`** untuk komponen ini — branch selector sudah diimplementasikan manual tanpa external deps
2. **`AdminFooter`** wajib dipakai di semua halaman admin yang tidak punya `TablePagination` — tambahkan `pb-16` pada konten halaman
3. **`LoadingScreen`** sudah terpasang di `ProtectedRoute` — tidak perlu setup tambahan
4. **Keyframes animasi** loading ada di `src/index.css` — jangan di-overwrite
