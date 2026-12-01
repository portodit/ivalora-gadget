# [TASK] Standarisasi Heading Semua Halaman Admin

**Commit refs:** `d1df695`, `f4b7411`, `2ae9a74`
**Files changed:**
- `src/components/shared/PageHeader.tsx`
- `src/pages/admin/produk/MasterProductsPage.tsx`
- `src/pages/admin/produk/StockProductsPage.tsx`
- `src/pages/admin/katalog/KatalogPage.tsx`
- `src/pages/admin/katalog/DiscountCodesPage.tsx`
- `src/pages/admin/produk/StokOpnamePage.tsx`
- Dan 10 halaman admin lainnya (lihat commit `d1df695`)

---

## Aturan Heading Standar (referensi: halaman POS, Transaksi, Faktur)

| Elemen | Class |
|---|---|
| Heading utama halaman | `text-xl font-bold` (Poppins 700) |
| Sub-heading / deskripsi | `font-medium` (weight 500) |

---

## PageHeader Component

Di `PageHeader.tsx`, subtitle ditambahkan `font-medium`:

```tsx
// Sebelum
<p className="text-xs text-muted-foreground">{subtitle}</p>

// Sesudah
<p className="text-xs font-medium text-muted-foreground">{subtitle}</p>
```

Untuk `compact=false` (default — page-level header): heading tetap `text-xl font-bold`
Untuk `compact=true` (sticky mini header): heading `text-base font-semibold` — tetap tidak berubah

---

## Hapus `compact` prop dari MasterProductsPage & StockProductsPage

`compact={true}` pada `<PageHeader>` memaksa ukuran `text-base font-semibold` — ini salah. Kedua halaman ini harus pakai heading `text-xl font-bold` sama seperti POS.

```tsx
// Sebelum (MasterProductsPage & StockProductsPage)
<PageHeader compact={true} title="..." subtitle="..." />

// Sesudah
<PageHeader title="..." subtitle="..." />
```

---

## Halaman yang di-update headingnya

Semua heading dari `text-lg font-semibold` atau `text-base font-semibold` diubah ke `text-xl font-bold`:

- Master Data Produk
- Stok Produk (IMEI/unit)
- Stok Opname — heading utama + heading Jadwal + sub-heading Jadwal
- Katalog — heading + subtitle
- Kode Diskon — heading + subtitle
- Laporan
- Diskon & Sale
- Flash Sale
- Manajemen Cabang
- Manajemen Admin
- Manajemen Customer
- Kanal Pembayaran
- Riwayat Transaksi
- Ekspedisi
