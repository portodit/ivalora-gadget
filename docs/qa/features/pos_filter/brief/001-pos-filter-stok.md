# Test Brief 001 — POS Filter Dinamis & Stok Test

**Tanggal Brief:** 2026-03-31  
**Status:** ⏳ Pending  
**Author:** Replit Agent  
**Feature:** Point of Sale — Filter Seri, Filter Tipe, Category Cards

---

## Scope Pengujian

### Perubahan yang ditest (commit terbaru):
1. **Filter Seri Dinamis** — dropdown seri berubah sesuai kategori aktif
2. **Filter Tipe Auto-Disable** — AirPods, iPad, Apple Watch, MacBook → Tipe terkunci "Resmi"
3. **Category Cards Canonical** — MacBook selalu muncul meski tidak ada stok
4. **Reset Filter Seri** — ganti kategori → filter seri otomatis reset
5. **Mobile Panel** — Filter seri juga muncul di panel mobile

---

## Data Test yang Disiapkan

Stok yang sudah di-seed ke Supabase (branch: Eastern Park):

| Produk | Kategori | IMEI / Unit | Harga |
|--------|----------|-------------|-------|
| iPhone 14 Pro Max 256GB Black | iPhone | 354001234567890 | Rp 13.500.000 |
| iPhone 13 128GB Pink | iPhone | 354009876543210 | Rp 7.200.000 |
| AMINO Cable C to C | Aksesoris | 1 unit | Rp 299.000 |
| Apple Cable C to C | Aksesoris | 1 unit | Rp 299.000 |
| Apple Cable C to Lightning | Aksesoris | 1 unit | Rp 299.000 |
| AirPods Max USB-C | Aksesoris | 1 unit | Rp 299.000 |
| AirPods Pro 2nd Gen | Aksesoris | 1 unit | Rp 299.000 |
| ... (12 total aksesoris) | Aksesoris | 1 unit each | Rp 299.000 |

> ⚠️ **Catatan DB:** Kolom `qty_available` belum ada di schema Supabase (belum di-migrate oleh Replit).  
> Aksesoris diinsert 1 baris = 1 unit. Untuk support qty >1 per input, perlu koordinasi dengan Replit untuk tambah kolom.

---

## Test Cases

### TC-001: Filter Seri saat tab "Semua" aktif

**Precondition:** POS halaman terbuka, tab aktif = "Semua"  
**Steps:**
1. Klik dropdown "Semua Seri"
2. Perhatikan isi dropdown

**Expected Result:**
- Dropdown menampilkan SEMUA seri dari semua kategori (iPhone + Aksesoris + dll)
- Label dropdown: "Semua Seri"

**Result:** ⏳

---

### TC-002: Filter Seri saat tab "iPhone" aktif

**Precondition:** POS halaman terbuka  
**Steps:**
1. Klik tab "iPhone"
2. Klik dropdown filter seri

**Expected Result:**
- Dropdown HANYA menampilkan seri iPhone (iPhone 11, 12, 13, 14 Pro Max, dll)
- Label default: "Semua iPhone Seri"
- Tidak ada seri AirPods, Cable, Watch, dll di dropdown

**Result:** ⏳

---

### TC-003: Filter Seri saat tab "Aksesoris" aktif

**Precondition:** Tab "Aksesoris" diklik  
**Steps:**
1. Klik filter seri

**Expected Result:**
- Dropdown menampilkan HANYA seri aksesoris (AMINO Cable, Apple Cable, dll)
- Label default: "Semua Aksesoris Seri"

**Result:** ⏳

---

### TC-004: Filter Tipe saat AirPods aktif

**Precondition:** Tab "AirPods" diklik  
**Expected Result:**
- Filter Tipe menampilkan label "Resmi" dan tidak bisa diklik (disabled/greyed out)
- Filter Tipe tidak membuka dropdown

**Result:** ⏳

---

### TC-005: Filter Tipe saat iPad aktif

**Expected Result:** Sama dengan TC-004 — Tipe locked "Resmi"

**Result:** ⏳

---

### TC-006: Filter Tipe saat MacBook aktif

**Expected Result:** Sama dengan TC-004 — Tipe locked "Resmi"

**Result:** ⏳

---

### TC-007: MacBook card muncul meski stok = 0

**Expected Result:**
- Card "MacBook" muncul di category cards
- Card dalam kondisi disabled (greyed out, tidak bisa diklik)
- Tidak menyebabkan error

**Result:** ⏳

---

### TC-008: Reset filter seri saat ganti kategori

**Precondition:** Filter seri diset ke "iPhone 14 Pro Max"  
**Steps:**
1. Klik tab "Aksesoris"

**Expected Result:**
- Filter seri otomatis reset ke "Semua Aksesoris Seri"
- Produk yang ditampilkan adalah aksesoris semua (tanpa filter seri aktif)

**Result:** ⏳

---

### TC-009: iPhone di POS muncul 2 unit

**Precondition:** Tab "iPhone" aktif  
**Expected Result:**
- Tepat 2 unit iPhone muncul
- iPhone 14 Pro Max 256GB Black (IMEI: 354001234567890)
- iPhone 13 128GB Pink (IMEI: 354009876543210)

**Result:** ⏳

---

### TC-010: Aksesoris di POS muncul 12 unit

**Precondition:** Tab "Aksesoris" aktif  
**Expected Result:**
- 12 unit aksesoris muncul
- Semua dengan harga Rp 299.000

**Result:** ⏳

---

### TC-011: Filter Tipe kembali aktif saat ganti ke iPhone

**Precondition:** Tab "AirPods" aktif (Tipe disabled)  
**Steps:**
1. Klik tab "iPhone"

**Expected Result:**
- Filter Tipe kembali aktif (bisa diklik)
- Menampilkan pilihan: Semua Tipe, Resmi BC, Resmi iBox, Inter, dll

**Result:** ⏳

---

## Known Issues / Limitations

1. **`qty_available` belum ada di DB** — Aksesoris saat ini disimpan sebagai 1 unit per row, bukan dengan qty. Perlu migrasi kolom dari Replit.
2. **MacBook tidak ada master product** — Category card MacBook muncul tapi disabled karena belum ada produk MacBook di database.
3. **AirPods di "Aksesoris"** — Beberapa seri AirPods mungkin masuk ke kategori `airpods`, bukan `accessory`. Pastikan filter seri aksesoris tidak mencampur dengan airpods.

---

## Link Terkait

- Halaman POS: `/admin/transaksi/pos`
- File: `src/pages/admin/transaksi/POSPage.tsx`
- Component: `src/components/admin/transaksi/POSCategoryCards.tsx`
- Commit: (isi setelah commit)
