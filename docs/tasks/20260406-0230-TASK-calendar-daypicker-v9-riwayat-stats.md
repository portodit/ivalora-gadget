# TASK: calendar.tsx — react-day-picker v9 API Fix + Tambahan Minor StockProductsPage

**Tanggal:** 2026-04-06
**Commit:** `60a7f28b`
**Dikerjakan oleh:** Replit Agent

---

## Ringkasan

`calendar.tsx` dari shadcn/ui menggunakan API react-day-picker v8 namun package yang terinstal
sudah v9, sehingga DateRangePicker di RiwayatTransaksiPage error/tidak tampil.

Selain itu, commit ini memperbaiki StockProductsPage: branch filter kedua (desktop filter bar)
yang masih menggunakan `<Select>` shadcn biasa diganti dengan `SearchableDropdown` agar
konsisten dengan semua halaman lain.

---

## File yang Diubah

| File | Status | Keterangan |
|---|---|---|
| `src/components/ui/calendar.tsx` | Modified | Rewrite untuk react-day-picker v9 |
| `src/pages/admin/produk/StockProductsPage.tsx` | Modified | Branch filter kedua → SearchableDropdown |

---

## Perubahan: calendar.tsx (react-day-picker v9)

### Mapping Class Names v8 → v9

| v8 | v9 |
|---|---|
| `months` | tidak ada wrapper, gunakan `flex gap-4` |
| `caption` | `month_caption` |
| `caption_label` | `month_caption` label |
| `nav_button` / `nav_button_previous` | `button_previous` |
| `nav_button` / `nav_button_next` | `button_next` |
| `table` | `month_grid` |
| `head_row` | `weekdays` |
| `head_cell` | `weekday` |
| `row` | `week` |
| `cell` | `day` |
| `day` | `day_button` |
| `day_selected` | `selected` |
| `day_today` | `today` |
| `day_outside` | `outside` |
| `day_disabled` | `disabled` |
| `day_range_middle` | `range_middle` |
| `day_hidden` | `hidden` |
| `day_range_start` | `range_start` |
| `day_range_end` | `range_end` |

### Komponen Icon

v8 menggunakan `components.IconLeft` dan `components.IconRight`.
v9 menggunakan satu komponen `components.Chevron` dengan prop `orientation`:

```tsx
components={{
  Chevron: ({ orientation, ...props }) =>
    orientation === "left"
      ? <ChevronLeft {...props} className="h-4 w-4" />
      : <ChevronRight {...props} className="h-4 w-4" />,
}}
```

### classNames Lengkap (v9)

```tsx
classNames={{
  months: "flex flex-col sm:flex-row gap-4",
  month: "flex flex-col gap-4",
  month_caption: "flex justify-center pt-1 relative items-center w-full",
  caption_label: "text-sm font-medium",
  nav: "flex items-center gap-1",
  button_previous: cn(buttonVariants({ variant: "outline" }), "absolute left-1 h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100"),
  button_next: cn(buttonVariants({ variant: "outline" }), "absolute right-1 h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100"),
  month_grid: "w-full border-collapse space-x-1",
  weekdays: "flex",
  weekday: "text-muted-foreground rounded-md w-8 font-normal text-[0.8rem]",
  week: "flex w-full mt-2",
  day: "relative p-0 text-center text-sm focus-within:relative focus-within:z-20 [&:has([aria-selected])]:bg-accent [&:has([aria-selected].outside)]:bg-accent/50 [&:has([aria-selected].range_end)]:rounded-r-md first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md",
  day_button: cn(buttonVariants({ variant: "ghost" }), "h-8 w-8 p-0 font-normal aria-selected:opacity-100"),
  range_start: "range_start",
  range_end: "range_end",
  selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
  today: "bg-accent text-accent-foreground",
  outside: "outside text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground",
  disabled: "text-muted-foreground opacity-50",
  range_middle: "aria-selected:bg-accent aria-selected:text-accent-foreground",
  hidden: "invisible",
}}
```

---

## Perubahan: StockProductsPage — Branch Filter Kedua

Branch filter **kedua** di desktop filter bar diganti dari `<Select>` shadcn ke `<SearchableDropdown>`:

```tsx
// Sebelum
<Select value={selectedBranch2} onValueChange={setSelectedBranch2}>
  <SelectTrigger className="h-9 text-xs flex-1 min-w-[120px]">
    <SelectValue placeholder="Cabang 2" />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="all">Semua Cabang</SelectItem>
    {branches.map(b => <SelectItem key={b.code} value={b.code}>{b.name}</SelectItem>)}
  </SelectContent>
</Select>

// Sesudah
<SearchableDropdown
  compact
  showAllOption
  allLabel="Semua Cabang"
  options={branches.map(b => ({ id: b.code, name: b.name }))}
  value={selectedBranch2}
  onChange={setSelectedBranch2}
  placeholder="Cabang 2"
  searchPlaceholder="Cari cabang..."
  align="left"
  triggerClassName="flex-1 min-w-[120px]"
/>
```
