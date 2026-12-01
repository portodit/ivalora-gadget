## Task: POS — NegoModal, Section Titles, Toggle Pengiriman (Switch), Terminologi

**Tanggal**: 2026-04-05
**Commit**: 4fcff68
**Dikerjakan oleh**: Replit (Claude)

### Perubahan

#### `src/components/ui/calendar.tsx`
- Update class names dari react-day-picker v8 → v9:
  - `months` → `gap-4` (ganti `space-y-4`)
  - `caption` → `month_caption`
  - `nav_button` → `button_previous` / `button_next` (dengan class `absolute left-1`/`right-1` inline)
  - `table` → `month_grid`, `head_row` → `weekdays`, `head_cell` → `weekday`
  - `row` → `week`, `cell` → `day`, `day` → `day_button`
  - `day_selected` → `selected`, `day_today` → `today`, `day_outside` → `outside`
  - `day_disabled` → `disabled`, `day_range_middle` → `range_middle`, `day_hidden` → `hidden`
  - `range_start` / `range_end` menggunakan class `rdp-range_start` / `rdp-range_end`
  - `components.IconLeft` / `IconRight` → `components.Chevron` dengan prop `orientation`

#### `src/pages/admin/transaksi/POSPage.tsx`
**Imports baru:**
- `Handshake`, `BadgeCheck` dari lucide-react
- `Switch` dari `@/components/ui/switch`
- `Slider` dari `@/components/ui/slider`
- `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle` dari `@/components/ui/dialog`

**Tipe `CartItem` — tambah 3 field:**
```ts
is_negotiated: boolean;
negotiated_price: number | null;
final_price: number;
```

**Komponen `NegoModal` (baru):**
- Props: `unit`, `open`, `onClose`, `onConfirm(isNego, negoPrice)`
- Dua pilihan mode: **Tanpa Nego** (harga penuh + dapat bonus) dan **Nego** (tentukan harga, tanpa bonus)
- Mode `nego`: input harga manual + `Slider` (range 50%–100% dari `selling_price`)
- Batas minimum harga: `Math.ceil(selling_price * 0.5)`
- Indikator persentase harga (badge merah jika < 75%, oranye jika ≥ 75%)
- Reset state saat `open` berubah
- Tombol "Konfirmasi" disabled jika mode masih `"none"`

**Toggle Pengiriman:**
- Ganti `Checkbox` → `Switch` untuk toggle `needs_shipping`
- Tambah label section: "KONFIGURASI PENGIRIMAN" (uppercase, tracking-wider)
- Label "Aktifkan Pengiriman" dengan ikon `Truck` — posisi di kiri, Switch di kanan (`justify-between`)
- Label field alamat (`Provinsi`, `Kota`, `Kecamatan`, `Kelurahan`, `Alamat Lengkap`, `Kode Pos`) ganti dari `text-muted-foreground font-medium` → `text-foreground font-semibold`

### Aturan Bisnis
- Transaksi nego = `is_negotiated: true` → tidak mendapat bonus
- Transaksi tanpa nego = harga penuh → dapat bonus sesuai aturan bonus produk
- Harga nego minimal 50% dari `selling_price`
