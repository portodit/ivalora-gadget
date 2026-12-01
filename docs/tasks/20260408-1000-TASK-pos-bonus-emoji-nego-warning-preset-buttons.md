# TASK: POS — Emoji Bonus Label, Warning Nego Lebih Besar, Tombol Preset Diskon

**Tanggal:** 2026-04-08
**Scope:** `src/pages/admin/transaksi/POSPage.tsx`
**Commit:** `02a156b`

---

## Perubahan yang Dilakukan

### 1. Emoji 🎁 di Label "Ada Bonus"

**Lokasi:** `ProductCard` (non-compact, ~baris 456) & `CartItemRow` bonus section (~baris 656)

Tambahkan emoji `🎁` di depan teks "Ada Bonus" pada kedua tempat kemunculan badge tersebut.

**Sebelum:**
```tsx
Ada Bonus
```

**Sesudah:**
```tsx
🎁 Ada Bonus
```

---

### 2. Warning "Bonus gratis tidak berlaku saat nego" — Diperbesar

**Lokasi:** `CartItemRow` inline nego form (~baris 631)

Ubah ukuran teks warning dari `text-[9px]` menjadi `text-xs font-semibold`.

**Sebelum:**
```tsx
<p className="text-[9px] text-orange-600 dark:text-orange-400 flex items-center gap-1">
  <span>⚠</span> Bonus gratis tidak berlaku saat nego
</p>
```

**Sesudah:**
```tsx
<p className="text-xs font-semibold text-orange-600 dark:text-orange-400 flex items-center gap-1">
  <span>⚠</span> Bonus gratis tidak berlaku saat nego
</p>
```

---

### 3. Tombol Preset Diskon Nego: −50rb & −100rb

**Lokasi:** `CartItemRow` inline nego form, di antara input diskon dan info harga setelah nego.

Tambahkan 2 tombol preset di bawah input diskon. Tombol aktif (nilainya sama dengan diskon saat ini) tampil solid orange, selainnya outline orange.

**Kode yang ditambahkan (setelah `</div>` input field):**
```tsx
{/* Tombol preset diskon nego */}
<div className="flex gap-1.5">
  {[50_000, 100_000].map(preset => (
    <button
      key={preset}
      type="button"
      onClick={() => { const v = clampDiscount(preset); setDiscount(v); setDiscountRaw(v.toString()); }}
      className={cn(
        "flex-1 h-7 rounded-md border text-[11px] font-bold transition-colors",
        clampDiscount(discount) === preset
          ? "bg-orange-500 border-orange-500 text-white"
          : "border-orange-300 text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/30"
      )}
    >
      −{preset === 50_000 ? "50rb" : "100rb"}
    </button>
  ))}
</div>
```

**Behavior:**
- Klik `−50rb` → input langsung set ke `50000` (atau kurang jika harga produk < 50rb)
- Klik `−100rb` → input langsung set ke `100000` (atau kurang jika harga produk < 100rb)
- `clampDiscount` sudah handle batas max = `Math.min(MAX_DISCOUNT, stockPrice)`
- Tombol highlight (solid orange) saat nilai diskon aktif cocok dengan preset

---

## Catatan untuk Replit

Perubahan ini **frontend-only**, tidak ada perubahan schema DB, RLS, atau Edge Functions.

Replit cukup apply perubahan visual di `POSPage.tsx` sesuai deskripsi di atas. Tidak perlu action DB apapun.
