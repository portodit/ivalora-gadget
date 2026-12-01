# TASK: Fix Stok Tidak Kembali Saat Transaksi Dibatalkan

**Tanggal:** 2026-04-17  
**Priority:** HIGH — data integrity  
**Status:** PENDING

---

## Masalah

Transaksi yang sudah berstatus `cancelled` tidak mengembalikan unit/stok ke POS (`/admin/pos`). Unit-unit yang terlibat masih tertahan di `stock_status = 'reserved'` sehingga tidak bisa dijual kembali.

**Transaksi bermasalah (sudah cancelled, stok belum kembali):**
- `d800096c-0439-48f5-b5d5-9418b765a97e`
- `4e2a12fb-402e-4e30-b9c9-48c257d4b6a3`
- `b9acaa50-a12a-4003-882b-89513b712451`

---

## Root Cause Analisis

### Penyebab 1 — Auto-cancel bergantung pada UI (UTAMA)

Auto-cancel untuk transaksi expired diimplementasikan sebagai `useEffect` di `TransaksiDetailPage.tsx`. Artinya:

- Auto-cancel **hanya berjalan** saat halaman `/admin/transaksi/:id` dibuka oleh admin
- Jika tidak ada admin yang membuka halaman tersebut, transaksi tetap `pending` di DB
- Bahkan jika admin membuka halaman *setelah* expired → status baru di-update saat itu

**Konsekuensi:** Unit yang harusnya sudah bebas tetap `reserved`, tidak muncul di POS.

### Penyebab 2 — Tidak ada DB trigger

Tidak ada server-side guarantee (trigger/function PostgreSQL) yang memastikan `stock_units.stock_status` dikembalikan ke `available` saat `transactions.status` berubah ke `cancelled`. Semua logika stock release bergantung pada frontend berjalan sempurna.

### Penyebab 3 — Manual cancel menggunakan filter IMEI

Fungsi `handleCancel` di `TransaksiDetailPage.tsx` (baris ~1157–1163):

```typescript
const imeis = items.map(i => i.imei);
await supabase
  .from("stock_units")
  .update({ stock_status: "available", sold_reference_id: null })
  .in("imei", imeis)           // ← filter by IMEI (fragile)
  .eq("stock_status", "reserved");  // ← hanya kalau masih reserved
```

Masalah:
- Jika `items` state belum terload sempurna saat cancel → array kosong → tidak ada yang di-update
- Lebih baik pakai `sold_reference_id = transaction.id` (seperti di auto-cancel) yang lebih reliable

---

## Rencana Fix

### Step 1 — One-time data fix (immediate)

Jalankan SQL berikut di **Supabase Production SQL Editor** untuk mengembalikan stok 3 transaksi bermasalah:

```sql
-- Fix stock untuk 3 transaksi cancelled yang stoknya belum kembali
UPDATE public.stock_units
SET stock_status = 'available', sold_reference_id = NULL
WHERE sold_reference_id IN (
  'd800096c-0439-48f5-b5d5-9418b765a97e',
  '4e2a12fb-402e-4e30-b9c9-48c257d4b6a3',
  'b9acaa50-a12a-4003-882b-89513b712451'
)
AND stock_status = 'reserved';

-- Verifikasi
SELECT su.imei, su.stock_status, su.sold_reference_id, t.status as tx_status
FROM public.stock_units su
LEFT JOIN public.transactions t ON t.id = su.sold_reference_id
WHERE t.id IN (
  'd800096c-0439-48f5-b5d5-9418b765a97e',
  '4e2a12fb-402e-4e30-b9c9-48c257d4b6a3',
  'b9acaa50-a12a-4003-882b-89513b712451'
);
```

### Step 2 — Migration: PostgreSQL trigger (permanent fix)

Buat migration baru: `supabase/migrations/20260417000001_trigger_release_stock_on_cancel.sql`

Trigger ini memastikan setiap kali `transactions.status` berubah ke `cancelled` atau `failed`, semua unit yang terkait (`sold_reference_id = transaction.id`) otomatis dikembalikan ke `available` — **langsung di database level**, tidak bergantung pada frontend.

> File migration sudah dibuat di path di atas.

### Step 3 — Fix `handleCancel` di frontend

Ganti logika release stok dari filter IMEI → filter `sold_reference_id`:

**Before (TransaksiDetailPage.tsx ~1157):**
```typescript
if (items.length > 0) {
  const imeis = items.map(i => i.imei);
  await supabase
    .from("stock_units")
    .update({ stock_status: "available", sold_reference_id: null })
    .in("imei", imeis)
    .eq("stock_status", "reserved");
}
```

**After:**
```typescript
// Dengan DB trigger, ini jadi fallback — tapi tetap dijalankan untuk konsistensi immediate
await supabase
  .from("stock_units")
  .update({ stock_status: "available", sold_reference_id: null })
  .eq("sold_reference_id", id)
  .eq("stock_status", "reserved");
```

---

## Files yang Diubah

| File | Perubahan |
|---|---|
| `supabase/migrations/20260417000001_trigger_release_stock_on_cancel.sql` | NEW — DB trigger |
| `src/pages/admin/transaksi/TransaksiDetailPage.tsx` | Fix handleCancel: ganti filter IMEI → sold_reference_id |

---

## Testing

1. Buat transaksi baru di POS → pastikan unit jadi `reserved`
2. Buka detail transaksi → batalkan → cek di POS apakah unit kembali muncul
3. Buat transaksi → tunggu expired tanpa buka halaman → cek di POS apakah unit tetap kembali (via trigger)
4. Cek 3 transaksi lama → pastikan unit-nya sudah muncul di POS

---

## Deploy

```bash
# Apply migration ke production
supabase db push --linked

# Atau via SQL Editor langsung di Supabase dashboard production
```
