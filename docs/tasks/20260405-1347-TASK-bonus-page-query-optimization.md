# TASK: Optimasi Query Loading BonusProductsPage

**Tanggal:** 2026-04-05  
**File:** `src/pages/admin/katalog/BonusProductsPage.tsx`  
**Route:** `/admin/katalog/bonus`

---

## Masalah Sebelumnya

Halaman Bonus Produk menjalankan **4 query terpisah** saat mount:

| Query | Masalah |
|---|---|
| `bonus_items` | OK |
| `accessory_stock_summary` | OK |
| `master_products` | Fetch **semua** kategori padahal hanya `accessory` yang dibutuhkan |
| `bonus_rules` | Dijalankan terpisah dari `Promise.all`, HTTP round-trip sendiri |

- `fetchItems()` dan `fetchRules()` adalah dua `useCallback` terpisah yang dipanggil bersamaan di `useEffect` — tapi karena berbeda `Promise.all`, Supabase connection pool bisa menjadi bottleneck.
- `master_products` query mengambil semua produk (iPhone, iPad, MacBook, Watch, AirPods + aksesori) padahal `msMap` hanya digunakan untuk bonus dengan `track_stock = true` yang selalu linked ke `category = 'accessory'`.

---

## Perubahan yang Dilakukan

### 1. Gabungkan semua query ke satu `Promise.all`

Sebelum:
```ts
const fetchItems = useCallback(async () => { ... Promise.all([Q1, Q2, Q3]) ... }, []);
const fetchRules = useCallback(async () => { ... Q4 ... }, []);
useEffect(() => { fetchItems(); fetchRules(); }, [fetchItems, fetchRules]);
```

Sesudah:
```ts
const fetchAll = useCallback(async () => { ... Promise.all([Q1, Q2, Q3, Q4]) ... }, []);
useEffect(() => { fetchAll(); }, [fetchAll]);
```

### 2. Filter `master_products` ke `category = 'accessory'` saja

```ts
// Sebelum
db.from("master_products").select("id, series, category, is_active").is("deleted_at", null)

// Sesudah
db.from("master_products").select("id, series, category, is_active")
  .is("deleted_at", null).eq("category", "accessory")
```

### 3. Update semua callback pasca-mutasi

Semua `onSaved` dan `onRulesChange` yang sebelumnya memanggil `fetchItems` atau `fetchRules` terpisah sekarang memanggil `fetchAll`.

---

## Dampak

- Loading data lebih cepat karena 4 query berjalan dalam satu `Promise.all`
- Row yang di-fetch dari `master_products` berkurang signifikan (hanya aksesori)
- Kode lebih sederhana — satu fungsi `fetchAll` menggantikan dua fungsi terpisah
