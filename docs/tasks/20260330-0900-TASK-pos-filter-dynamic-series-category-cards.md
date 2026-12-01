## Task: POS Filter Dinamis — Seri, Tipe Auto-Disable, Category Cards

**Tanggal**: 2026-03-30
**Commit**: a59055b7
**File**: `src/pages/admin/transaksi/POSPage.tsx`

---

### Perubahan di POSPage.tsx

#### 1. Filter Seri — Dinamis dari Stok

Sebelumnya: filter seri statis (hardcoded per kategori).

Sekarang: list seri diambil live dari `master_products` JOIN `stock_units` —
hanya seri yang punya stok tersedia (`stock_status = 'available'`) yang muncul sebagai pilihan.

Query: `supabase.from("master_products").select("id, series, category, stock_units(...)").eq("is_active", true)` lalu digroup per kategori untuk generate opsi seri unik.

#### 2. Tipe — Auto-Disabled untuk Kategori Non-iPhone

Sebelumnya: filter Tipe selalu aktif.

Sekarang: filter Tipe (Resmi BC / iBox / Inter / dll) **di-disable otomatis** saat kategori aktif bukan iPhone. Kategori yang auto-disable Tipe:
- `airpods`
- `ipad`
- `watch`
- `macbook`

Kategori `iphone` tetap aktif, `accesoris` juga tetap (meski jarang relevan).

Helper: `isTipeDisabled(category: ProductCategory | null): boolean`

#### 3. Category Cards — Canonical

Category cards di POS sekarang selalu tampilkan 6 kategori canonical (bukan derived dari stok):
```
iPhone | iPad | Apple Watch | AirPods | Aksesoris | MacBook
```
Setiap card menampilkan jumlah unit available. Card MacBook tampil greyed-out / disabled kalau count = 0.

#### 4. Mobile Panel Filter Seri

Pada mobile view, filter seri dipindah ke dalam panel filter slide-up (`Sheet`) — bukan di drawer terpisah. Lebih mudah diakses dengan satu tangan.

---

### Action Replit

**Tidak ada perubahan schema DB.** Semua perubahan frontend-only.

Perlu diperhatikan: query di POS sekarang JOIN `stock_units` saat load halaman. Pastikan RLS pada `stock_units` dan `master_products` memperbolehkan `select` dari role yang login di POS (minimal `employee`).
