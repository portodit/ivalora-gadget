# TASK: SearchableDropdown — Design System Component

**Tanggal:** 2026-04-06

---

## Ringkasan

Ekstrak searchable dropdown dari `KanalPembayaranPage` menjadi komponen design system reusable, lalu terapkan ke seluruh halaman admin yang memiliki branch selector / branch filter.

---

## File yang Diubah

| File | Status | Keterangan |
|---|---|---|
| `src/components/shared/SearchableDropdown.tsx` | **Baru** | Design system component |
| `src/components/shared/index.ts` | Modified | Export `SearchableDropdown` + `SearchableDropdownOption` |
| `src/pages/admin/transaksi/KanalPembayaranPage.tsx` | Modified | Ganti inline dropdown → `<SearchableDropdown>` |
| `src/pages/admin/transaksi/POSPage.tsx` | Modified | Ganti inline dropdown + hapus state `branchDropdownOpen` |
| `src/pages/admin/transaksi/RiwayatTransaksiPage.tsx` | Modified | Ganti shadcn `<Select>` branch filter → `<SearchableDropdown compact>` |
| `src/pages/admin/produk/StockProductsPage.tsx` | Modified | Ganti 2x shadcn `<Select>` (mobile sheet + desktop row) → `<SearchableDropdown compact>` |
| `src/pages/admin/katalog/KatalogPage.tsx` | Modified | Ganti `<select>` native → `<SearchableDropdown>` |

---

## SearchableDropdown — API

```tsx
import { SearchableDropdown } from "@/components/shared/SearchableDropdown";

// Branch selector (full-size)
<SearchableDropdown
  options={allBranches}                   // { id, name, code? }[]
  value={selectedBranch?.id ?? null}
  onChange={(id) => setSelectedBranch(allBranches.find(b => b.id === id) ?? null)}
  placeholder="Pilih Cabang"
  searchPlaceholder="Cari cabang..."
  align="right"                           // "left" | "right" (default: "right")
/>

// Branch filter dengan "all" option (compact, filter bar style)
<SearchableDropdown
  compact                                 // h-9, rounded-lg, border tipis
  showAllOption                           // tampilkan row "Semua Cabang" di atas
  allLabel="Semua Cabang"
  options={branches}
  value={branchFilter}                    // bisa "all" atau branch id
  onChange={setBranchFilter}
  placeholder="Cabang"
  searchPlaceholder="Cari cabang..."
  align="right"
/>
```

### Props Lengkap

| Prop | Type | Default | Keterangan |
|---|---|---|---|
| `options` | `{id,name,code?}[]` | — | Daftar opsi |
| `value` | `string \| null` | — | ID terpilih, atau `"all"` |
| `onChange` | `(id: string) => void` | — | Callback saat opsi dipilih |
| `placeholder` | `string` | `"Pilih..."` | Label saat kosong |
| `searchPlaceholder` | `string` | `"Cari..."` | Placeholder search input |
| `align` | `"left" \| "right"` | `"right"` | Arah buka panel dropdown |
| `className` | `string` | — | Override wrapper div |
| `triggerClassName` | `string` | — | Override/extend trigger button class |
| `icon` | `React.ElementType` | `MapPin` | Icon di trigger & rows |
| `allLabel` | `string` | `"Semua"` | Label untuk "all" option |
| `showAllOption` | `boolean` | `false` | Tampilkan "all" row |
| `compact` | `boolean` | `false` | Style filter bar (h-9) |

---

## Perubahan per Halaman

### KanalPembayaranPage
- Hapus state: `branchOpen`, `branchSearch`
- Hapus `useRef` untuk branchRef
- Hapus `useEffect` outside-click handler untuk branch
- Hapus import: `Check`, `Search`
- Ganti ~60 baris JSX inline → 7 baris `<SearchableDropdown>`

### POSPage
- Hapus state: `branchDropdownOpen`
- Hapus `useRef`: `branchRef`
- Hapus `useEffect` outside-click handler untuk branch
- Ganti inline dropdown di sidebar POS → `<SearchableDropdown triggerClassName="w-full ...">`

### RiwayatTransaksiPage
- Ganti `<Select value={branchFilter}>` (shadcn) → `<SearchableDropdown compact showAllOption>`
- `Store` icon tidak lagi digunakan di branch trigger (tetap ada untuk channel icons)

### StockProductsPage
- Ganti 2 tempat: mobile Sheet filter + desktop filter row
- Keduanya pakai `compact showAllOption allLabel="Semua Cabang"`
- Desktop: tambah `triggerClassName="flex-1 min-w-[120px]"` agar ikut flex behavior

### KatalogPage
- Ganti `<select>` native → `<SearchableDropdown>`
- Hapus `MapPin` dari lucide imports (tidak dipakai lagi)
- `branches` dipetakan: `{ id, name: city ? "${name} — ${city}" : name }`

---

## Catatan

- Komponen **tidak butuh dependency eksternal** (no cmdk, no radix, dll)
- Manage own open/close state + outside-click handler
- `compact` mode: `h-9 rounded-lg border` (cocok untuk filter bar)
- Default mode: `rounded-xl border-2` (cocok untuk header selector)
- Search realtime by `name` + `code`
