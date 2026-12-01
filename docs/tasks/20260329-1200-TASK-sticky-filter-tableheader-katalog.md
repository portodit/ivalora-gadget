## Task: Sticky Filter Card + Sticky Table Header di Halaman Katalog Produk

**Tanggal**: 2026-03-29 12:00
**File**: `src/pages/admin/katalog/KatalogPage.tsx`

### Perubahan

#### 1. Sticky Block — Stats Cards + Filter Bar (baris ~679-754)
Dibungkus dalam satu `div` dengan class:
```
sticky top-16 z-20 bg-background py-3 -mx-4 md:-mx-6 px-4 md:px-6 border-b border-border space-y-3
```
- `sticky top-16`: menempel di bawah navbar (DashboardLayout header h-16 = 64px)
- `z-20`: di atas konten tabel
- `bg-background`: background solid agar konten di bawah tidak terlihat tembus
- `-mx-4 md:-mx-6 px-4 md:px-6`: extend ke full width container (kompensasi padding DashboardLayout)
- `border-b border-border`: border bawah untuk pemisah visual saat sticky aktif

Isi sticky block:
- 4 stat cards (Total SKU, SKU di Katalog, Draft, Stok Habis)
- Filter bar (search input + Status/Kategori/Stok selects + view toggle + refresh)

#### 2. Table Wrapper — Hapus `overflow-hidden` (baris ~915)
Dari: `bg-card border border-border rounded-2xl overflow-hidden`
Ke: `bg-card border border-border rounded-2xl`

`overflow-hidden` pada parent container mematikan `position: sticky` pada elemen di dalamnya.
Menghapusnya memungkinkan `<thead>` menjadi sticky tanpa kehilangan border/rounding visual.

#### 3. Sticky Table Header (baris ~918)
`<thead>` diberi class `sticky top-52 z-10`
- `top-52` = 13rem = 208px ≈ navbar (64px) + sticky filter block (~144px)
- `z-10`: di atas baris tabel tapi di bawah sticky filter block (z-20)
- `<tr>` diubah ke `bg-muted/95 backdrop-blur-sm` (dari `bg-muted/40`) untuk opacity yang cukup saat melayang di atas konten tabel

### Visual Result
- Scroll ke bawah → stats cards + filter bar tetap terlihat di atas
- Scroll tabel yang panjang → header kolom tetap terlihat
- Tidak ada konten yang terlewati atau tersembunyi
