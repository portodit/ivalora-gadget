## Task: BonusProductsPage — Auto-Deactivation Saat Master Product Dinonaktifkan

**Tanggal**: 2026-04-05
**Commit**: b28d6b0

### Perubahan
- `src/pages/admin/katalog/BonusProductsPage.tsx`:

**Types & Helpers baru (di atas file):**
```ts
type MasterStatusMap = Record<string, boolean>; // master_product_id → is_active

function isMasterBlocked(item: BonusItem, msMap: MasterStatusMap): boolean {
  if (!item.master_product_id) return false;
  return msMap[item.master_product_id] === false;
}

function isBonusAvailableForPOS(item: BonusItem, msMap: MasterStatusMap, stocks: StockSummary[]): boolean {
  if (!item.is_active) return false;
  if (isMasterBlocked(item, msMap)) return false;
  if (item.track_stock && item.master_product_id) {
    const s = stocks.find(s => s.master_product_id === item.master_product_id);
    if (!s || s.qty_remaining <= 0) return false;
  }
  return true;
}
```

**StockBadge** — tambah prop `masterBlocked?: boolean`:
- Jika `masterBlocked = true` → tampilkan badge amber "Nonaktif Otomatis" (menggantikan badge stok)

**BonusCard** — tambah prop `msMap: MasterStatusMap`:
- Jika `isMasterBlocked(item, msMap)` → tampilkan badge amber "Nonaktif Otomatis" dengan tooltip "Produk master dinonaktifkan. Bonus ini tidak akan muncul di POS."

**KanbanColumn** — tambah prop `msMap: MasterStatusMap`, teruskan ke setiap `BonusCard`

**PengaturanPerProdukTab** — tambah props `msMap` + `stocks`:
- Chips bonus di tabel pengaturan: jika bonus blocked (master nonaktif) atau stok habis → chip warna amber + ikon `AlertTriangle`

**TambahPengaturanModal** — tambah prop `msMap`:
- Filter `activeBonus`: `b.is_active && !isMasterBlocked(b, msMap)`
- Bonus yang master-nya nonaktif tidak muncul di daftar pilihan saat tambah pengaturan baru

**fetchItems** — fetch semua master products tanpa filter `is_active`:
- Tambah `.select("id, series, category, is_active")` tanpa `.eq("is_active", true)`
- Build `masterStatusMap: MasterStatusMap` → `{ [id]: is_active }`
- State `allMasters` untuk dropdown `AddBonusModal` tetap hanya yang aktif: `.filter(m => m.is_active !== false)`

**Main component** — tambah state `msMap`, teruskan ke `KanbanColumn` dan `PengaturanPerProdukTab`

### Aturan Bisnis
- Bonus "Nonaktif Otomatis" = `item.is_active = true` tapi `master_products.is_active = false`
- Tidak perlu ubah kolom `is_active` di `bonus_items` — ini hanya logika tampilan + filter POS
- Saat master product diaktifkan kembali → badge hilang otomatis (msMap di-refresh saat fetchItems)
