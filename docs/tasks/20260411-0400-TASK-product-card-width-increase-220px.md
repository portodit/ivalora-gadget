# TASK: Product Card Width — Grid Minmax 220px

**Tanggal:** 2026-04-11
**Platform:** Replit
**Status:** ✅ Selesai

---

## Perubahan

### Grid Template
- `gridTemplateColumns` diubah dari `repeat(auto-fill, minmax(150px, 1fr))` → `repeat(auto-fill, minmax(220px, 1fr))`
- Berlaku untuk grid produk dan skeleton loading

### Tujuan
- Card lebih lebar sehingga frame foto rasio **4:5 (1080x1350)** tampil lebih besar dan proporsional
- Layout card tetap **horizontal** (foto kiri 45% aspect-[4/5], info kanan)
- Grid otomatis adjust: 4-5 kolom di layar besar, 2-3 kolom di layar kecil

## File yang Diubah
- `src/pages/admin/transaksi/POSPage.tsx` (2 grid instances: loading skeleton + product grid)
