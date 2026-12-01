# TASK: RiwayatTransaksiPage — Card/Table View Toggle + Bulk Delete + Stats Badges

**Tanggal:** 2026-04-06
**Commit:** `37dd8e45`
**Dikerjakan oleh:** Replit Agent

---

## Ringkasan

Halaman Riwayat Transaksi sebelumnya hanya memiliki tampilan kartu (card view).
Task ini menambahkan:
1. **Toggle view card ↔ table** menggunakan `AdminDataTable` (identik dengan `MasterProductsPage`)
2. **Bulk delete** dengan checkbox always-visible + delete bar di atas tabel
3. **Tombol Export & Refresh** di filter bar
4. **Stats badges lebih besar** (amount `text-base`, label "TRX" `text-xs`)

---

## File yang Diubah

| File | Status | Keterangan |
|---|---|---|
| `src/pages/admin/transaksi/RiwayatTransaksiPage.tsx` | Modified | Semua perubahan di bawah |

---

## Perubahan Detail

### State Baru

```ts
const [viewMode, setViewMode] = useState<"card" | "table">("card");
const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
```

`selectedIds` direset otomatis saat `viewMode` berganti.

### Toggle View

Tombol di sudut kanan atas (di filter bar area):
```tsx
<div className="flex items-center gap-1 border border-border rounded-lg p-0.5">
  <button onClick={() => setViewMode("card")} className={cn("...", viewMode === "card" && "bg-muted")}>
    <LayoutGrid className="w-3.5 h-3.5" />
  </button>
  <button onClick={() => setViewMode("table")} className={cn("...", viewMode === "table" && "bg-muted")}>
    <Table2 className="w-3.5 h-3.5" />
  </button>
</div>
```

### Table View — AdminDataTable

```tsx
{viewMode === "table" && (
  <AdminDataTable
    filterBarHeight={filterBarRef.current?.offsetHeight ?? 0}
    infoBar={selectedIds.size > 0 ? (
      <div className="flex items-center gap-2 px-4 py-2 bg-destructive/10 border-b border-destructive/20">
        <span className="text-xs font-semibold text-destructive">{selectedIds.size} dipilih</span>
        <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={handleBulkDelete}>
          Hapus Terpilih
        </Button>
      </div>
    ) : null}
    headerRow={
      <tr>
        <th className="w-8 px-3 py-3"><Checkbox ... /></th>
        <th>Kode</th>
        <th>Customer</th>
        <th>Tanggal</th>
        <th>Metode</th>
        <th>Status</th>
        <th>Total</th>
        <th>Aksi</th>
      </tr>
    }
  >
    {transactions.map(tx => (
      <tr key={tx.id} className="hover:bg-muted/30">
        <td><Checkbox checked={selectedIds.has(tx.id)} onCheckedChange={...} /></td>
        ...
      </tr>
    ))}
  </AdminDataTable>
)}
```

### Bulk Delete

```ts
const handleBulkDelete = async () => {
  const ids = Array.from(selectedIds);
  await supabase.from("transactions").delete().in("id", ids);
  setSelectedIds(new Set());
  fetchTransactions();
};
```

Tampilkan konfirmasi dialog (AlertDialog) sebelum eksekusi delete.

### Stats Badges — Ukuran Baru

Sebelum: `text-sm` (amount), `text-[9px]` (label "TRX")
Sesudah: `text-base font-bold` (amount), `text-xs` (label "TRX")

---

## Komponen Terkait

### AdminDataTable

**File:** `src/components/shared/AdminDataTable.tsx`

```tsx
<AdminDataTable
  filterBarHeight={number}      // tinggi filter bar agar tabel bisa sticky + offset
  infoBar?: React.ReactNode     // konten di atas header tabel (bulk delete bar, info, dll)
  headerRow: React.ReactNode    // <tr> dengan <th> untuk header tabel
  children: React.ReactNode     // <tr> rows konten
  className?: string
/>
```

Tabel menggunakan `sticky top-0` untuk header, dengan `overflow-y-auto` pada container.
