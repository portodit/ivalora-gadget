## Task: Stok Filter Overflow Fix + UnitDetailDrawer Redesign

**Tanggal**: 2026-03-31
**Commit**: 21b424dc
**Files**:
- `src/pages/admin/produk/StockProductsPage.tsx`
- `src/components/admin/produk/UnitDetailDrawer.tsx`

---

### 1. StockProductsPage — Filter Row Overflow Fix

**Masalah**: Pada desktop, filter row menggunakan `flex` tanpa `flex-wrap`. Ketika semua filter ditampilkan (termasuk tombol Tanggal), item terakhir overflow keluar dari card section.

**Fix**: Tambah `flex-wrap` pada filter row desktop (`className="... flex-wrap ..."`) agar semua item filter tetap di dalam card section meski layar sempit.

---

### 2. UnitDetailDrawer — Custom Underline Tab Bar

**Masalah**: Drawer detail unit menggunakan shadcn `<Tabs>/<TabsList>/<TabsTrigger>` yang punya default styling "box" (border kotak di sekeliling tab aktif). Hasil visual tidak sesuai desain yang diinginkan.

**Fix**: Ganti shadcn Tabs dengan **custom tab bar** berbasis `<button>` + CSS underline:
- Tab aktif: border bawah warna `primary`, text `primary`
- Tab tidak aktif: text `muted-foreground`, hover subtle
- Tidak ada `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` dari shadcn

Semua import shadcn Tabs dihapus dari file ini.

---

### 3. UnitDetailDrawer — Riwayat Tab: Entry Awal "Unit Masuk Stok"

Tab **Riwayat** sekarang selalu dimulai dengan entry synthetic **"Unit Masuk Stok"** di paling atas timeline:

```
[icon] Unit Masuk Stok
       Status awal: <status pertama> · Supplier: <nama supplier>
       <received_at>
```

Entry ini dibuat dari data `received_at` + `supplier` + status paling awal yang ditemukan di audit log (atau fallback ke `stock_status` unit itu sendiri). Tidak diambil dari DB — digenerate di frontend.

Setelah entry awal, baru muncul log perubahan status dari `stock_units_audit_log`.

Kalau belum ada perubahan sama sekali sejak masuk stok, tampilkan:
> "Belum ada perubahan data sejak masuk stok."

---

### Action Replit

**Tidak ada perubahan schema DB.** Semua perubahan frontend-only.
