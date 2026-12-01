# [MUST-READ] Revamp Halaman Stok IMEI → Manajemen Stok Produk

**Tanggal**: 2026-03-29 08:00
**Tipe**: Frontend Revamp Besar
**Prioritas**: TINGGI — baca sebelum mengerjakan task lain

---

## Ringkasan

Halaman **Stok IMEI** (`/admin/stok-imei`) sudah direvamp menjadi **Manajemen Stok Produk** (`/admin/stok-produk`). File lamanya adalah `StockIMEIPage.tsx`, file barunya adalah **`StockProductsPage.tsx`** di lokasi yang sama:

```
src/pages/admin/produk/StockProductsPage.tsx   ← INI FILE BARUNYA
src/pages/admin/produk/StockIMEIPage.tsx        ← FILE LAMA (masih ada tapi sudah tidak dipakai di route)
```

Route sudah diperbarui di `src/App.tsx`:
```tsx
// Redirect lama ke baru
<Route path="/admin/stok-imei" element={<Navigate to="/admin/stok-produk" replace />} />

// Route baru
<Route path="/admin/stok-produk" element={<ProtectedRoute><StockProductsPage /></ProtectedRoute>} />
```

---

## Perubahan Utama di StockProductsPage.tsx

### 1. Tiga Tipe Tracking (Bukan Hanya IMEI)

| Kategori | Tipe Tracking | Identifier |
|---|---|---|
| iPhone | IMEI | `imei` column |
| iPad, MacBook, Watch, AirPods | Serial Number | `serial_number` column |
| Aksesoris | Qty | `qty_available` column |

Helper function: `getTrackingType(category)` → `"imei" | "serial_number" | "qty"` di `src/lib/stock-units.ts`

### 2. Samsung Dihapus Total

Ivalora tidak menjual Android. `ProductCategory` sekarang:
```ts
type ProductCategory = "iphone" | "ipad" | "macbook" | "watch" | "airpods" | "accessory"
// "samsung" sudah dihapus
```

### 3. Kolom Baru di DB yang Sudah Ada

Kolom berikut sudah ada di tabel `stock_units` (migrasi sudah dijalankan):
- `serial_number TEXT` — untuk iPad, MacBook, Watch, AirPods
- `qty_available INTEGER` — untuk Aksesoris
- `cost_price_per_unit NUMERIC(15,2)` — harga modal per pcs (aksesoris)
- `imei` — sekarang nullable (bukan NOT NULL lagi)

### 4. UI yang Berubah di Halaman

- Judul: "Stok IMEI" → "Manajemen Stok Produk"
- Filter kategori tidak lagi menampilkan Samsung
- Kolom IMEI di tabel berubah label sesuai kategori (IMEI / Serial Number / —)
- Badge tipe garansi lebih besar dan kontras
- Badge kategori "iPhone" dihapus (redundan dengan nama produk)
- Cards status (Semua/Tersedia/dll) + filter panel sticky saat scroll
- Kolom Cabang auto-hide saat filter cabang aktif
- Durasi stok tampil inline di kolom Produk (bukan kolom terpisah)
- Kolom Tgl Masuk dipindah ke sebelah kiri kolom IMEI/Serial

---

## Yang TIDAK Perlu Diubah Replit

- Route sudah benar — tidak perlu ubah App.tsx
- File `StockIMEIPage.tsx` tidak perlu dihapus (biarkan saja)
- Semua komponen pendukung (`UnitDetailDrawer`, `AddUnitModal`, dll) sudah diperbarui

---

## Verifikasi

Buka `/admin/stok-produk` di dashboard — halaman sudah berjalan dengan tiga tipe tracking.
