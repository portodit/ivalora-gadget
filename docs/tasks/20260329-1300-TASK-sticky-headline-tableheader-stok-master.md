## Task: Sticky Headline + Table Header di Stok Produk & Master Data Produk

**Tanggal**: 2026-03-29 15:00 *(diupdate — hapus sticky thead yang menyebabkan header muncul di tengah tabel)*
**Files**:
- `src/pages/admin/produk/StockProductsPage.tsx`
- `src/pages/admin/produk/MasterProductsPage.tsx`

---

### StockProductsPage.tsx (/admin/stok-produk)

#### Sticky Block Diperluas
Sebelumnya sticky block hanya berisi summary cards + filter panel.
Sekarang headline ikut masuk ke dalam sticky block:
```
sticky top-16 z-20 bg-background -mx-4 sm:-mx-6 px-4 sm:px-6 border-b border-border
```
Struktur di dalam:
1. Page header row: "Manajemen Stok Produk" + subtitle + buttons (pt-3 pb-2)
2. space-y-3 wrapper berisi:
   - Summary cards (horizontal scroll)
   - Filter panel (2 baris: search/sort + dropdown filters)
   - pb-3 (bottom padding + border pemisah)

#### Table Header Fix
- Hapus `overflow-hidden` dari wrapper tabel
- `<thead>` sticky `top-[280px] z-10` (64px navbar + 216px sticky block)
- Font kolom: `text-xs` → `text-sm font-bold`, warna `text-foreground/70`
- Setiap `<TableHead>` diberi `bg-muted` secara eksplisit (bukan di row/thead) — cara browser-proof agar rows data yang scroll di bawah tidak tembus header

---

### MasterProductsPage.tsx (/admin/master-produk)

#### Sticky Block
```
sticky top-16 z-20 bg-background -mx-4 sm:-mx-6 px-4 sm:px-6 border-b border-border
```
Isi (diurutkan dari atas ke bawah):
1. Page header: "Master Data Produk" + subtitle + buttons (pt-3 pb-2)
2. Desktop filter bar: search + Tipe/Status/Cabang/Unit/Katalog selects (pb-2)
3. **CategoryStatsCards** (hidden desktop, `lg:block pb-3`) — Semua / iPhone / iPad / Apple Watch / MacBook / Aksesoris / AirPods

CategoryStatsCards juga di-render di luar sticky (`lg:hidden`) untuk mobile/tablet agar tetap tampil meski tidak sticky.

#### Table Header Fix
- `<TableHeader>` sticky `top-[260px] z-10`
  (64px navbar + ~188px sticky block [60px header + 48px filter + 80px cards])
- Setiap `<TableHead>` diberi `bg-muted` eksplisit → background solid, tidak transparan
- TableRow diberi `border-b border-border` (hapus `bg-muted/95 backdrop-blur-sm` yang bermasalah)

#### Kenapa bg-muted harus di `<th>` bukan di `<tr>` atau `<thead>`
Browser tidak menerapkan background dari `<thead>` atau `<tr>` ke posisi sticky dengan benar di semua browser — background harus ada langsung di elemen `<th>` agar rows data yang scroll dari bawah benar-benar tertutup.

---

### Visual Result
- Scroll ke bawah → judul + filter + category cards tetap di atas (desktop)
- Scroll tabel panjang → header kolom tetap terlihat dan **tidak tembus** oleh rows data
- Mobile: category cards scroll biasa (tidak sticky), layout tetap responsive
