# TASK: POS — Customer Form UX Overhaul (Lock-from-Search, Card Redesign, Edit Mode)

**Tanggal:** 2026-04-12
**File utama:** `src/pages/admin/transaksi/POSPage.tsx`
**Status:** ✅ Selesai

---

## Latar Belakang

Flow pemilihan customer di POS tab "Pelanggan" perlu ditingkatkan:
1. Saat customer ditemukan via search, form masih terbuka penuh — harusnya collapse jadi card ringkas
2. Card customer yang sudah dipilih terlalu polos / all-green
3. Hasil search unified bisa duplikat (phone sama, muncul 2× dari registered + guest)
4. Nama customer bisa kosong karena manage-customer API tidak merge nama dari transaksi

---

## Perubahan

### 1. State Baru
```ts
const [customerLockedFromSearch, setCustomerLockedFromSearch] = useState(false);
const [editingCustomer, setEditingCustomer] = useState(false);
```

### 2. Lock-from-Search Flow
Saat customer dipilih dari unified search atau conflict card:
- `customerLockedFromSearch = true`
- Form di-collapse jadi compact card (tidak lagi tampil full form)
- Tombol "Ganti" → kembali ke search (`clearSelectedCustomer`)
- Tombol "Edit" → buka inline edit mode di dalam card

### 3. Compact Customer Card (Guest & Registered)
Struktur card baru:
```
┌────────────────────────────────────────┐
│ ✓ DATA PELANGGAN    [Edit] · [Ganti]  │
├────────────────────────────────────────┤
│  [A]  Nama                             │
│       TANPA AKUN / AKUN TERDAFTAR      │
│  📱   08xxxxxxxxxx                     │
│  ✉    email@...                        │
│  📍   2 alamat tersimpan               │
└────────────────────────────────────────┘
```

- Avatar: inisial nama, warna primary
- Nama kosong: tampil `(Nama belum ada)` italic muted
- Address row: counter `"X alamat tersimpan"` untuk registered customer

### 4. Inline Edit Mode
Klik "Edit" → field Nama / WA / Email muncul inline di dalam card
Klik "Simpan" → kembali ke view mode dengan data yang sudah diubah

```tsx
{editingCustomer ? (
  <div className="space-y-2">
    <Input value={guestName} onChange={...} />
    <Input value={guestPhone} onChange={...} />
    <Input value={guestEmail} onChange={...} />
  </div>
) : (
  /* view mode */
)}
```

### 5. Fix: Unified Search Dedup by Phone
**Sebelum:** manage-customer API bisa return multiple akun registered dengan phone sama + empty name → muncul 3 duplikat di hasil search.

**Sesudah:** merge semua raw results by phone:
- 1 entry per phone number
- `type = registered` jika salah satunya registered
- `name` diisi dari entry manapun yang punya nama (termasuk dari `transactions` guest)
- `email` diisi dari registered account

```ts
const byPhone = new Map<string, RawEntry>();
for (const r of raw) {
  const existing = byPhone.get(r.phone);
  if (!existing) byPhone.set(r.phone, r);
  else byPhone.set(r.phone, {
    ...existing,
    type: either_registered ? "registered" : "guest",
    name: existing.name || r.name,
    email: existing.email || r.email,
  });
}
```

### 6. Conflict Cards (Phone/Email duplikat)
Klik conflict card → set `customerLockedFromSearch = true` (collapse ke compact card).
Hover effect: `"Gunakan Akun →"` muncul di pojok kanan.

---

## File Terdampak
- `src/pages/admin/transaksi/POSPage.tsx`
