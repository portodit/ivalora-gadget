# MUST-READ: DOKU VA Number — Pending (Butuh Perubahan Backend)

**Tanggal:** 2026-04-06
**Status:** ⏳ BELUM DIKERJAKAN — membutuhkan perubahan Supabase edge function + schema DB
**Terkait:** TransaksiDetailPage → DOKU payment section

---

## Permintaan Fitur

Admin ingin melihat **nomor virtual account (VA number)** DOKU langsung di halaman detail
transaksi — tanpa harus membuka link pembayaran DOKU.

Saat ini, nomor VA tidak tersimpan di database karena edge function `doku-create-checkout`
hanya menyimpan `payment_url`, `token_id`, dan `expired_date`.

---

## Konteks Teknis

### Flow DOKU Saat Ini (Non-SNAP)

1. Admin klik "Buat Link Pembayaran" di halaman transaksi
2. Frontend POST ke edge function `doku-create-checkout`
3. Edge function call DOKU API → DOKU return response yang berisi (antara lain):
   - `payment_url` — link halaman checkout DOKU
   - `token_id` — token untuk void
   - `expired_date` — masa aktif
   - **`virtual_account_info.virtual_account_number`** ← **ini yang belum disimpan**
4. Edge function hanya return `{ payment_url, token_id, expired_date }`
5. Frontend save ke kolom `doku_payment_url`, `doku_token_id`, `doku_expired_date`

### Yang Perlu Ditambahkan

**A. Supabase Edge Function** — `doku-create-checkout`

Perlu menambahkan ekstraksi `va_number` dari response DOKU dan mengembalikannya:

```ts
// Di dalam edge function (Supabase)
const dokuResponse = await fetch("https://api.doku.com/checkout/v1/payment", { ... });
const dokuData = await dokuResponse.json();

// Tambah ekstraksi ini:
const va_number = dokuData?.virtual_account_info?.virtual_account_number
  ?? dokuData?.payment_info?.payment_code   // untuk e-wallet/OVO/etc
  ?? null;

return new Response(JSON.stringify({
  success: true,
  data: {
    payment_url: dokuData.payment_url,
    token_id: dokuData.order.invoice_number,
    expired_date: dokuData.order.line_items?.[0]?.expired_date,
    va_number,  // ← tambah ini
  }
}), { headers: { "Content-Type": "application/json" } });
```

**B. Database Schema** — tabel `transactions`

Tambah kolom baru:
```sql
ALTER TABLE transactions
ADD COLUMN doku_va_number TEXT DEFAULT NULL;
```

**C. Frontend** — `TransaksiDetailPage.tsx`

Tambah ke interface `Transaction`:
```ts
doku_va_number: string | null;
```

Tambah ke `handleRegenerateDokuLink` — setelah dapat response:
```ts
const { payment_url, token_id, expired_date, va_number } = json.data;
await supabase.from("transactions").update({
  doku_payment_url: payment_url,
  doku_token_id: token_id,
  doku_expired_date: expired_date,
  doku_va_number: va_number ?? null,  // ← tambah ini
}).eq("id", id);
```

Tampilkan di UI — di dalam payment info card (sudah ada di commit `5ea3c3ea`):
```tsx
{transaction.doku_va_number && (
  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border">
    <span className="text-xs text-muted-foreground">Nomor VA</span>
    <span className="text-sm font-bold text-foreground tabular-nums flex items-center gap-1">
      {transaction.doku_va_number}
      <CopyButton text={transaction.doku_va_number} />
    </span>
  </div>
)}
```

---

## Catatan Penting

- **Nomor VA hanya tersedia** untuk transaksi yang menggunakan Virtual Account (BCA, BNI, BRI,
  Mandiri, BSI, Permata, CIMB, Danamon, BTN, Maybank, BNC, Sinarmas).
- Untuk e-wallet (OVO, DANA, ShopeePay, LinkAja) dan QRIS: tidak ada VA number, gunakan
  `payment_code` atau `qr_string` dari response DOKU.
- Untuk Alfamart/Indomaret: gunakan `payment_code` (kode bayar di kasir).
- DOKU API Non-SNAP mengembalikan VA number dalam response **saat order dibuat**, bukan saat
  customer membuka halaman checkout.

---

## Field DOKU per Metode Pembayaran

| Metode | Field di Response DOKU |
|---|---|
| Virtual Account | `virtual_account_info.virtual_account_number` |
| QRIS | `qr_info.qr_content` atau `qr_info.qr_url` |
| OVO | `emoney_info.payment_code` |
| DANA | `emoney_info.payment_code` |
| ShopeePay | `emoney_info.payment_code` |
| Alfamart/Indomaret | `otc_info.payment_code` |

---

## File yang Perlu Diubah

| File | Lokasi | Keterangan |
|---|---|---|
| `doku-create-checkout` | Supabase Edge Functions | Tambah ekstraksi + return `va_number` |
| `transactions` | Supabase DB Schema | Tambah kolom `doku_va_number TEXT` |
| `src/pages/admin/transaksi/TransaksiDetailPage.tsx` | Frontend | Simpan + tampilkan `doku_va_number` |

---

## Edge Function: doku-create-checkout

Edge function ini ada di **Supabase Dashboard → Edge Functions → doku-create-checkout**.
Tidak bisa diedit dari Replit atau Replit — harus melalui Supabase Dashboard atau Supabase CLI.
