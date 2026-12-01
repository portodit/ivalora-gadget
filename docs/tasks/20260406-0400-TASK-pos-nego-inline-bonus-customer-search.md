# TASK: POSPage — Inline Nego (Maks 100rb), Bonus Names, Customer Search UI

**Tanggal:** 2026-04-06
**Commit:** `7de7c9fa`
**Dikerjakan oleh:** Replit Agent

---

## Ringkasan

Tiga perubahan UI di halaman POS:

1. **Nego inline** — hapus popup `NegoModal`, ganti dengan panel inline di CartItemRow (maks diskon Rp 100.000, bonus otomatis tidak berlaku saat nego)
2. **Nama bonus lebih besar dan tebal** di kartu item keranjang
3. **Kartu hasil pencarian customer** format lebih informatif (nama besar, nomor/email per baris, badge lebih besar)

---

## File yang Diubah

| File | Status | Keterangan |
|---|---|---|
| `src/pages/admin/transaksi/POSPage.tsx` | Modified | Semua perubahan di bawah |

---

## Perubahan 1: Inline Nego di CartItemRow

### Sebelum
- Ada komponen `NegoModal` (Dialog popup) terpisah
- State: `negoTarget`, `negoTargetItem`, `negoModalOpen`
- `CartItemRow.onNego: () => void` — hanya membuka modal
- Batas harga minimum: 50% dari `selling_price`

### Sesudah
- **Hapus `NegoModal` component** dari JSX (fungsinya tetap ada di file tapi tidak dipakai)
- **Hapus state:** `negoTarget`, `negoTargetItem`, `negoModalOpen`
- **CartItemRow.onNego:** `(isNego: boolean, negoPrice: number | null) => void`
- **State inline baru di CartItemRow:**

```ts
const MAX_DISCOUNT = 100_000; // Rp 100.000
const currentDiscount = item.is_negotiated && item.negotiated_price != null
  ? Math.max(0, stockPrice - item.negotiated_price)
  : 0;

const [negoOpen, setNegoOpen] = useState(false);
const [discount, setDiscount] = useState(currentDiscount);
const [discountRaw, setDiscountRaw] = useState(currentDiscount.toString());
```

### Handler CartItemRow

```ts
const clampDiscount = (v: number) => Math.min(Math.max(0, v), Math.min(MAX_DISCOUNT, stockPrice));

const handleApplyNego = () => {
  const finalDiscount = clampDiscount(discount);
  if (finalDiscount <= 0) {
    onNego?.(false, null);         // hapus nego → tanpa nego
  } else {
    onNego?.(true, stockPrice - finalDiscount); // terapkan nego
  }
  setNegoOpen(false);
};
```

### UI Inline Nego (saat negoOpen = false, item belum nego)

```tsx
<button onClick={handleOpenNego}
  className="text-[10px] font-medium text-muted-foreground hover:text-orange-600 transition-colors flex items-center gap-0.5">
  <Handshake className="w-3 h-3" /> Nego?
</button>
```

### UI Inline Nego (saat negoOpen = false, item sudah nego)

```tsx
<>
  <button onClick={handleOpenNego} className="text-[10px] font-semibold text-orange-600 hover:text-orange-700">
    Edit Nego (−{formatCurrency(currentDiscount)})
  </button>
  <span className="text-muted-foreground/50 text-[10px]">·</span>
  <button onClick={handleRemoveNego} className="text-[10px] text-muted-foreground hover:text-foreground">
    Hapus Nego
  </button>
</>
```

### UI Panel Input Nego (saat negoOpen = true)

```tsx
<div className="px-2.5 pb-2.5 border-t border-border/60 bg-orange-50/40 dark:bg-orange-950/10">
  <div className="pt-2.5 space-y-2">
    <div className="flex items-center justify-between">
      <p className="text-[10px] font-semibold text-foreground">Diskon Nego</p>
      <p className="text-[9px] text-muted-foreground">maks. Rp 100.000</p>
    </div>
    <div className="flex items-center gap-2">
      <span className="text-xs font-semibold text-muted-foreground shrink-0">Rp</span>
      <input
        type="text"
        inputMode="numeric"
        value={discountRaw}
        onChange={e => handleDiscountInput(e.target.value)}
        onBlur={() => setDiscountRaw(...)}
        placeholder="0"
        autoFocus
        className="flex-1 h-8 rounded-md border border-input bg-background px-2 text-sm font-bold tabular-nums outline-none focus:ring-2 focus:ring-ring"
      />
    </div>
    {discount > 0 && (
      <p className="text-[10px] text-muted-foreground">
        Harga setelah nego: <span className="font-bold text-foreground">{formatCurrency(stockPrice - clampDiscount(discount))}</span>
      </p>
    )}
    <p className="text-[9px] text-orange-600 dark:text-orange-400 flex items-center gap-1">
      <span>⚠</span> Bonus gratis tidak berlaku saat nego
    </p>
    <div className="flex gap-2">
      <button onClick={() => setNegoOpen(false)} className="flex-1 h-7 rounded-md border ...">Batal</button>
      <button onClick={handleApplyNego} className="flex-1 h-7 rounded-md bg-orange-500 text-white ...">
        {discount > 0 ? "Terapkan Nego" : "Hapus Nego"}
      </button>
    </div>
  </div>
</div>
```

### Fungsi applyNegoForItem (pengganti confirmNegoEdit di main component)

```ts
const applyNegoForItem = (unitId: string, isNego: boolean, negoPrice: number | null) => {
  setCart(prev => prev.map(c => {
    if (c.unit.id !== unitId) return c;
    const finalPrice = isNego && negoPrice !== null ? negoPrice : (c.unit.selling_price ?? 0);
    return { ...c, is_negotiated: isNego, negotiated_price: isNego ? negoPrice : null, final_price: finalPrice };
  }));
};
```

### Call Site di Main Component

```tsx
<CartItemRow
  key={item.unit.id}
  item={item}
  onRemove={removeFromCart}
  onToggle={toggleCartItem}
  onNego={(isNego, negoPrice) => applyNegoForItem(item.unit.id, isNego, negoPrice)}
  bonusItems={categoryBonusMap[getMasterProduct(item.unit)?.category ?? ""] ?? []}
/>
```

---

## Perubahan 2: Bonus Names Lebih Besar

**Sebelum:**
```tsx
<p className="text-[8px] text-center text-muted-foreground leading-tight line-clamp-2 w-full">{b.name}</p>
```

**Sesudah:**
```tsx
<p className="text-[10px] font-semibold text-center text-foreground leading-tight line-clamp-2 w-full">{b.name}</p>
```

---

## Perubahan 3: Customer Search Card UI

### Header Section

```tsx
// Sebelum
<p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Pembeli</p>
<p className="text-xs font-semibold text-foreground">Temukan Data Pembeli</p>

// Sesudah
<p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Customer</p>
<p className="text-xs font-semibold text-foreground">Temukan Data Customer</p>
```

### Search Result Card (per hasil pencarian)

**Sebelum:**
```tsx
<button className="w-full text-left px-3 py-2.5 hover:bg-muted/50">
  <div className="flex items-center gap-2">
    <p className="text-xs font-semibold text-foreground flex-1 truncate">{r.name}</p>
    <span className="text-[9px] font-medium px-1.5 py-0.5 rounded-full border leading-none shrink-0">
      {r.type === "registered" ? "Terdaftar" : `Tanpa Akun${r.count ? ` · ${r.count}x` : ""}`}
    </span>
  </div>
  {r.phone && <p className="text-[10px] text-neutral-500 mt-0.5">{r.phone}</p>}
  {r.email && <p className="text-[10px] text-neutral-500">{r.email}</p>}
</button>
```

**Sesudah:**
```tsx
<button className="w-full text-left px-3 py-3 hover:bg-muted/50">
  <div className="flex items-start justify-between gap-2 mb-1.5">
    <p className="text-sm font-bold text-foreground leading-tight">{r.name}</p>
    <span className={cn("text-[10px] font-semibold px-2 py-1 rounded-full border leading-none shrink-0",
      r.type === "registered"
        ? "bg-blue-500/10 text-blue-700 border-blue-500/20"
        : "bg-neutral-500/10 text-neutral-600 border-neutral-500/20")}>
      {r.type === "registered"
        ? "Terdaftar"
        : r.count ? `Tanpa Akun · ${r.count}× Transaksi` : "Tanpa Akun"
      }
    </span>
  </div>
  <p className="text-xs text-neutral-500">
    <span className="text-neutral-400 text-[10px]">No. Telepon</span>{" "}
    {r.phone
      ? <span className="font-medium text-foreground">{r.phone}</span>
      : <span className="italic text-neutral-400">belum terdaftar</span>}
  </p>
  <p className="text-xs text-neutral-500 mt-0.5">
    <span className="text-neutral-400 text-[10px]">Email</span>{" "}
    {r.email
      ? <span className="font-medium text-foreground">{r.email}</span>
      : <span className="italic text-neutral-400">belum terdaftar</span>}
  </p>
</button>
```

### Label Lainnya yang Berubah

| Sebelum | Sesudah |
|---|---|
| "Temukan Data Pembeli" | "Temukan Data Customer" |
| "Data pembeli tidak ditemukan." | "Data customer tidak ditemukan." |
| "Buat Data Pembeli Baru" | "Buat Data Customer Baru" |
| "Cari Data Pembeli yang Ada" | "Cari Data Customer yang Ada" |
| "Pembeli Terdaftar" | "Customer Terdaftar" |
| Section header "Pembeli" | Section header "Customer" |

---

## Aturan Bisnis Nego

- Diskon nego maksimal **Rp 100.000** dari `selling_price`
- Saat item `is_negotiated = true`: bonus gratis **tidak tersedia** (showBonus = false)
- Jika diskon = 0 saat terapkan → otomatis kembali ke tanpa nego
