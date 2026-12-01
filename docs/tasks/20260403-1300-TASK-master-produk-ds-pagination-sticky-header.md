# [REPLIT] Master Data Produk — DS Migration + TablePagination + Sticky Header Fix

**Tanggal:** 2026-04-03
**Type:** TASK — Frontend only (no DB/RLS/Edge Function changes)
**File yang berubah:**
- `src/components/ui/table-pagination.tsx` ← BARU
- `src/components/shared/PageHeader.tsx` ← Update (tambah prop `compact`)
- `src/pages/admin/produk/MasterProductsPage.tsx` ← Update

---

## Latar Belakang

Hasil croscek design system pada halaman `/admin/master-produk` ditemukan:
- Sticky table header tidak bekerja (sticky pada `<thead>` kurang reliable, perlu pindah ke `<tr>`)
- Page header menggunakan raw `<h1>` + `<p>` bukan DS component
- Tombol warning (Kelola Status Kategori) menggunakan hardcoded Tailwind amber colors
- Pagination ditulis inline — logic paginationRange ~15 baris duplikat yang akan muncul di setiap halaman tabel
- Empty state & error state menggunakan raw `<div>` + `<p>` bukan DS `EmptyState`
- Raw `<button>` pada filter summary bukan `<Button variant="link">`

---

## Perubahan yang Dilakukan

### 1. `src/components/ui/table-pagination.tsx` — Component Baru (Design System)

Reusable fixed-bottom pagination bar untuk semua halaman tabel admin.

**Props:**
```tsx
<TablePagination
  page={page}
  totalPages={totalPages}
  totalCount={totalCount}
  pageSize={pageSize}
  pageSizeOptions={[15, 25, 50, 100]}  // optional, default sama
  onPageChange={setPage}
  onPageSizeChange={setPageSize}
  itemLabel="SKU"          // optional, default "data"
  sidebarOffset={true}     // optional, default true (md:left-[72px])
/>
```

Fitur:
- Fixed bottom bar dengan `backdrop-blur-sm`
- Page size selector kiri
- Prev/Next + numbered pages (dengan ellipsis) kanan
- Mobile: tampilkan `{page}/{totalPages}` saja
- `sidebarOffset` prop untuk menyesuaikan dengan sidebar 72px

### 2. `src/components/shared/PageHeader.tsx` — Tambah prop `compact`

```tsx
<PageHeader
  compact          // ← text-base font-semibold (untuk sticky dashboard header)
  title="..."
  subtitle="..."
  actions={...}
/>
```

`compact=false` (default) → `text-xl font-bold` (full-page header seperti sebelumnya)

### 3. `src/pages/admin/produk/MasterProductsPage.tsx`

| Fix | Sebelum | Sesudah |
|---|---|---|
| Sticky table header | `<TableHeader className="sticky top-0 z-10">` | `<TableRow className="sticky top-0 z-10">` (lebih reliable) |
| Page header | raw `<h1>` + `<p>` | `<PageHeader compact ...>` |
| Amber button | `border-amber-300 text-amber-700 hover:bg-amber-50` | `border-warning text-warning-foreground hover:bg-warning-bg` |
| Filter summary button | raw `<button className="text-primary">` | `<Button variant="link" size="sm">` |
| Empty state | raw `<div>` + `<p>` + `<PackageOpen>` | `<EmptyState icon={PackageOpen} ...>` |
| Error state | raw `<div>` + `<AlertCircle>` + `<p>` | `<EmptyState icon={AlertCircle} ...>` |
| Pagination | ~40 baris inline (paginationRange, Select, Button loop) | `<TablePagination ...>` 8 baris |

---

## Action untuk Replit

**Tidak ada action yang diperlukan.**
Semua perubahan hanya di `src/` — Replit cukup pull latest dari GitHub.

---

## Checklist

- [x] `TablePagination` component dibuat di `src/components/ui/`
- [x] `PageHeader` diupdate dengan prop `compact`
- [x] Sticky table header dipindah ke `TableRow`
- [x] Page header pakai `PageHeader compact`
- [x] Amber hardcoded → warning DS tokens
- [x] Filter summary `<button>` → `<Button variant="link">`
- [x] Empty state & error state → `<EmptyState>`
- [x] Pagination inline → `<TablePagination>`
- [x] `useMemo` + `ChevronLeft/Right` import dihapus dari page (tidak dipakai lagi)
- [x] TypeScript check bersih
- [x] Commit ke GitHub
