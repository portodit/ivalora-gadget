# TASK: POS — Auto-fill Nama Customer, Fix Counter VA, Search Bar DOKU

**Tanggal:** 2026-04-08
**Scope:** `src/pages/admin/transaksi/POSPage.tsx`
**Commit:** (lihat git log)

---

## Perubahan yang Dilakukan

### 1. Auto-fill Nama Customer saat Enter / Klik Buat Baru

**Problem:** Saat user ketik nama customer di search field dan tidak ditemukan, harus ketik ulang nama di form baru.

**Fix:**
- Input search customer sekarang handle `onKeyDown`: jika `Enter` ditekan dan query >= 2 karakter, langsung buka form baru dengan field **Nama Pembeli** sudah terisi sesuai keyword yang diketik.
- Tombol "Buat Data Customer Baru" (saat tidak ditemukan) juga auto-fill nama sebelum membuka form.

**Kode perubahan — `onKeyDown` di Input search:**
```tsx
onKeyDown={e => {
  if (e.key === "Enter" && unifiedQuery.trim().length >= 2 && !unifiedLoading) {
    setGuestName(unifiedQuery.trim());
    setCustomerType("guest");
    setShowCustomerForm(true);
    setUnifiedResults([]);
  }
}}
```

**Kode perubahan — tombol Buat Data Customer Baru (saat not found):**
```tsx
onClick={() => { setGuestName(unifiedQuery.trim()); setCustomerType("guest"); setShowCustomerForm(true); }}
```

---

### 2. Counter Jumlah Metode di Accordion DOKU — Diperbesar

**Lokasi:** Section header accordion DOKU (counter `methods.length` di kanan label)

**Sebelum:**
```tsx
<span className="text-[10px] text-muted-foreground">{methods.length}</span>
```

**Sesudah:**
```tsx
<span className="text-sm font-bold text-foreground">{methods.length}</span>
```

---

### 3. Search Bar di Atas Pilih Metode DOKU

**State baru:** `const [dokuSearch, setDokuSearch] = useState("")` — ditambahkan di dekat `openDokuSections`.

**Behavior:**
- Saat field kosong → tampil accordion normal (per seksi VA / E-Wallet / PayLater / Lainnya)
- Saat ada keyword → sembunyikan accordion, tampilkan flat list hasil filter dari seluruh `DOKU_METHODS` yang cocok (match `fullName` atau `label`, case-insensitive)
- Ada tombol × di kanan search untuk clear
- Reset `dokuSearch` saat user switch ke mode Manual

**Kode search input (taruh di atas `{!dokuSearch.trim() && DOKU_SECTIONS.map(...)`):**
```tsx
<div className="relative">
  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
  <Input
    value={dokuSearch}
    onChange={e => setDokuSearch(e.target.value)}
    placeholder="Cari kanal pembayaran..."
    className="h-8 text-xs pl-8 pr-8"
  />
  {dokuSearch && (
    <button onClick={() => setDokuSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
      <X className="w-3 h-3" />
    </button>
  )}
</div>

{/* Flat search results */}
{dokuSearch.trim().length > 0 ? (
  (() => {
    const q = dokuSearch.trim().toLowerCase();
    const filtered = DOKU_METHODS.filter(m =>
      m.fullName.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)
    );
    return filtered.length === 0 ? (
      <p className="text-xs text-muted-foreground text-center py-3">Tidak ada kanal yang cocok.</p>
    ) : (
      <div className="grid grid-cols-1 gap-2">
        {filtered.map(m => { /* sama persis dengan method card di dalam accordion */ })}
      </div>
    );
  })()
) : null}

{/* Normal accordion — hidden when searching */}
{!dokuSearch.trim() && DOKU_SECTIONS.map(sec => { ... })}
```

---

## Catatan untuk Replit

Perubahan ini **frontend-only**, tidak ada perubahan schema DB, RLS, atau Edge Functions.

Replit cukup apply perubahan di `POSPage.tsx` sesuai deskripsi + kode di atas.
