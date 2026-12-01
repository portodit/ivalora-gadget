# MUST-READ: Split Payment — Detail Page, List Page & DB Migration

**Tanggal:** 2026-04-12
**File utama:**
- `src/pages/admin/transaksi/TransaksiDetailPage.tsx`
- `src/pages/admin/transaksi/RiwayatTransaksiPage.tsx`
- `supabase/migrations/20260412000001_add_split_channels_to_transactions.sql`
**Status:** ✅ Selesai + Migrasi sudah dijalankan di production

---

## DB Migration

```sql
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS split_channels JSONB;
```

Kolom ini menyimpan array channel pembayaran per transaksi split. Sudah dijalankan di project `mreqldvlkkedcgyxcaon` via Management API.

### Struktur per elemen `split_channels`
```ts
interface SplitChannel {
  idx: number;
  type: "doku" | "manual";
  method_key: string;
  method_name: string;        // fullName, e.g. "Bank Negara Indonesia (BNI)"
  nominal: number;
  fee: number;
  include_fee: boolean;
  status: "pending" | "paid" | "failed" | "expired";
  doku_payment_url: string | null;
  doku_va_number: string | null;
  doku_token_id: string | null;
  doku_expired_date: string | null;
  payment_proof_url: string | null;
  admin_notified: boolean;
  confirmed_at: string | null;
  confirmed_by: string | null;
}
```

---

## TransaksiDetailPage — Split Payment Section

### Logika tampil
- `isSplit = payment_method_name?.startsWith("Split:")`
- Section "Metode Pembayaran (Split)" muncul menggantikan section DOKU/Manual biasa

### Dua mode tampil
1. **Fallback** (saat `split_channels` null): parse channel dari string `payment_method_name`, tampilkan card sederhana tanpa interaksi
2. **Full** (saat `split_channels` ada data): summary card + per-channel interactive cards

### Summary Card
Tabel nama kanal + nominal + status (Lunas/Pending) untuk semua channel.

### Per-Channel Card
Setiap channel punya card terpisah dengan:
- **Channel locking**: kanal N hanya bisa diakses setelah kanal N-1 `status === "paid"`
- **DOKU channel**: VA number display + countdown expired + tombol Cek Status + kirim WA
- **Manual channel**: upload bukti transfer + checkbox "Admin sudah dikabari" + tombol Konfirmasi

### Channel Locking
```ts
const prevPaid = idx === 0 || split_channels[idx - 1]?.status === "paid";
// Jika !prevPaid → card di-dim + label "Terkunci"
```

### Completion
Saat semua channel `status === "paid"`:
- Transaction status → `completed`
- Stock unit → `sold`
- Faktur auto-generate

### Auto-poll DOKU Split
`useEffect` poll `doku-check-order` setiap 10 detik untuk channel DOKU yang pending.

### Logo kanal di banner terminal (expired/cancelled)
`PaymentMethodBadge` diupdate untuk split: tampilkan "Split Payment (BNI & Akulaku)" bukan raw string.

---

## RiwayatTransaksiPage — Split Channel Display

### `parseSplitChannels(pmName)`
Parse string `"Split: Transfer BNI Rp6.000 | Akulaku Rp4.001"` → array `{ name, nominal }`.

### `SplitChannelBadge`
Per-channel row: badge `K1`/`K2` + logo 24px + nama singkat + nominal.

### PaymentLogo
Deteksi prefix `"Split:"` → render `SplitChannelBadge` per channel, bukan logo tunggal.

### Col 4 (metode bayar)
Split tx: `items-start` (karena multi-row). Non-split: `items-end text-right`.

---

## Nama Kanal Singkat (`shortChannelName`)

Ditambahkan di kedua file. Lookup table `DOKU_SHORT_NAME`:
```ts
"Bank Negara Indonesia (BNI)" → "Transfer BNI"
"Bank Central Asia (BCA)"     → "Transfer BCA"
"Akulaku"                     → "Akulaku"
// dst.
```

Dipakai di: channel card header, summary row, `PaymentChannelLogo`, `SplitChannelBadge`.

### Label split di banner terminal
```ts
function splitPaymentLabel(pmName: string): string {
  // "Split: Bank Negara Indonesia (BNI) Rp6.000 | Akulaku Rp4.001"
  // → "Split Payment (BNI & Akulaku)"
}
```

---

## File Terdampak
- `src/pages/admin/transaksi/TransaksiDetailPage.tsx`
- `src/pages/admin/transaksi/RiwayatTransaksiPage.tsx`
- `supabase/migrations/20260412000001_add_split_channels_to_transactions.sql`
