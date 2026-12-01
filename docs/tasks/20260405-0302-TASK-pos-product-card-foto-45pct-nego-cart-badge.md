## Task: POS — Foto Card 45% Lebar, 4 Kolom Tetap, Nego Badge di Cart

**Tanggal**: 2026-04-05
**Commit**: 5900483
**Dikerjakan oleh**: Replit (Claude)

### Perubahan
- `src/pages/admin/transaksi/POSPage.tsx`:

**ProductCard:**
- Foto lebar **45% dari card** (proporsional), grid tetap **4 kolom**

**CartItem:**
- Border oranye jika `item.is_negotiated`: `border-orange-300 dark:border-orange-700`
- Ikon kiri: jika nego → `Handshake` (oranye), jika tidak → `Smartphone` (abu-abu)
- Label produk disertai badge kecil:
  - `Nego` → badge oranye (`bg-orange-100 text-orange-700`)
  - `Tanpa Nego` → badge biru (`bg-blue-100 text-blue-700`)
- Harga tampil sebagai `final_price` (bukan `selling_price`)
- Jika nego: tampilkan `selling_price` dengan `line-through` di sampingnya

### Aturan Bisnis
- `final_price` = `negotiated_price` jika nego, = `selling_price` jika tanpa nego
- CartItem menyimpan `is_negotiated`, `negotiated_price`, `final_price` yang diisi saat konfirmasi `NegoModal`
