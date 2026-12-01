## Task: Master Data Produk — Sticky Table Header

**Tanggal**: 2026-04-01
**Commit**: e0b71279
**File**: `src/pages/admin/produk/MasterProductsPage.tsx`

---

### Perubahan

Tabel di halaman Master Data Produk (`/admin/master-produk`) sebelumnya tidak punya sticky header — kalau scroll ke bawah, kolom KATEGORI / SERI / STORAGE / dll ikut menghilang.

**Fix**: Bungkus tabel dalam scrollable container independen:

```tsx
<div className="rounded-xl border border-border bg-card overflow-hidden">
  <div className="overflow-x-auto overflow-y-auto max-h-[calc(100svh-220px)] lg:max-h-[calc(100svh-308px)] min-h-64">
    <Table>
      <TableHeader className="sticky top-0 z-10">
        ...
```

- `overflow-y-auto` + `max-h` responsif: tabel scroll mandiri tanpa bergantung scroll halaman
- `max-h-[calc(100svh-220px)]`: mobile (filter bar lebih pendek)
- `max-h-[calc(100svh-308px)]`: desktop lg+ (sticky filter bar + category cards lebih tinggi)
- `TableHeader className="sticky top-0 z-10"`: header selalu terlihat saat scroll ke bawah
- `overflow-hidden` pada card wrapper: mempertahankan rounded corner

---

### Action Replit

**Tidak ada perubahan schema DB.** Frontend-only.

Kalau Replit ada versi tabel yang sama di halaman lain (misal: laporan, riwayat), pertimbangkan menerapkan pattern sticky header yang sama (`overflow-auto max-h-[calc(100svh-Npx)]` + `sticky top-0`) untuk konsistensi UX.
