## Task: POS — Default Tanpa Nego, Nego Switch di Cart, Bonus Badge & Bonus List

**Tanggal**: 2026-04-05
**Dikerjakan oleh**: Replit Agent

### Perubahan

- `src/pages/admin/transaksi/POSPage.tsx`

---

### 1. Default Tanpa Nego (tanpa modal)

**Sebelum:** klik produk → buka NegoModal → user pilih Tanpa Nego / Nego → baru masuk cart.

**Sesudah:** klik produk → langsung masuk cart sebagai `is_negotiated: false` (Tanpa Nego). NegoModal tidak lagi ditampilkan.

- `addToCart` (manual click) sekarang identik dengan scanner: langsung `setCart` dengan `is_negotiated: false`
- State `negoTarget`, `negoModalOpen`, dan fungsi `confirmNegoAdd` dihapus
- `<NegoModal>` tidak lagi di-render di JSX (komponen `NegoModal` masih ada di file sebagai dead code, tidak dihapus agar tidak merusak referensi internal)

---

### 2. Switch ke Nego dari dalam CartItemRow

**Fungsi baru:** `updateNegoInCart(unitId, isNego, negoPrice)` di komponen induk.

**Perubahan pada `CartItemRow`:**
- Props baru: `onNegoChange: (id, isNego, negoPrice) => void`
- State lokal baru: `negoEditOpen`, `negoInputRaw`
- Tombol **"+ Nego"** muncul di bawah harga jika item masih Tanpa Nego → klik membuka panel input harga inline
- Panel nego inline: input numeric, tombol OK / Batal, info harga normal
- Jika sudah Nego: tampil tombol **"Nego ✎"** (edit ulang) dan **"✕ Batalkan"** (kembali ke Tanpa Nego)
- Badge "Tanpa Nego" / "Nego" dihapus dari nama label (dipindahkan ke area harga sebagai tombol interaktif)

---

### 3. Bonus Badge di ProductCard

**Props baru:** `hasBonus?: boolean`

- Compact card: badge amber `🎁 Bonus` di baris badge (bersama warranty & kondisi)
- Non-compact card: badge amber `🎁 Bonus` overlay di pojok kiri bawah foto (hanya muncul jika belum di-cart)
- `hasBonus` dikirim `true` jika `getMasterProduct(unit)?.category === "iphone"`

---

### 4. Bonus Items List di CartItemRow

**Props baru:** `bonusItems: BonusItem[]`

- Interface `BonusItem { id, name, description }` ditambahkan ke file
- State baru di komponen induk: `bonusIphoneItems: BonusItem[]`
- `useEffect` fetch `bonus_rules` join `bonus_items` dengan filter `scope_type=category`, `category=iphone`, `is_active=true`, urut `sort_order`
- Jika `bonusItems.length > 0`: muncul section dark (`bg-neutral-900`) di bawah cart item dengan daftar bonus:
  - Badge merah `Hadiah Gratis`
  - Nama bonus item
- Cart item iphone otomatis mendapat `bonusItems={bonusIphoneItems}`, kategori lain mendapat `[]`

---

### Aturan Bisnis

- Tanpa Nego adalah default — tidak perlu interaksi modal saat menambah produk ke cart
- Nego hanya diaktifkan secara eksplisit oleh kasir via tombol "+ Nego" di dalam cart item
- Bonus berlaku untuk semua produk iPhone (scope `category=iphone`), tidak per SKU/unit spesifik
- Data bonus diambil real-time dari tabel `bonus_rules` ↔ `bonus_items` saat halaman POS dimuat
