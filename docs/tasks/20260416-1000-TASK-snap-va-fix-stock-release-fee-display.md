# Task: Fix SNAP VA Langsung Muncul + Stok Kembali dari Expired + Fee Admin Display

**Date:** April 16, 2026
**Commit:** `0412591`
**Files changed:**
- `supabase/functions/doku-create-checkout/index.ts`
- `src/pages/admin/transaksi/TransaksiDetailPage.tsx`
- `src/pages/admin/transaksi/RiwayatTransaksiPage.tsx`

---

## 1. Fix SNAP DGPC — VA Nomor Langsung Muncul Saat Transaksi Dibuat

### Root Cause
DOKU SNAP BI-SNAP VA v1.1 (DGPC mode) mewajibkan `customerNo` dimulai dengan digit **Prefix Customer No** yang spesifik per bank (dikonfigurasi di merchant portal DOKU). Kode lama generate `customerNo` sebagai angka random 8 digit tanpa prefix → DOKU menolak request → edge function fallback ke Classic Checkout → VA baru terbentuk setelah customer buka link pembayaran.

### Data Prefix dari DOKU Merchant Portal (sandbox)
| Bank | Channel | PSI | Prefix Customer No |
|---|---|---|---|
| BNI | VIRTUAL_ACCOUNT_BNI | 98829172 | 3 |
| BSI | VIRTUAL_ACCOUNT_BANK_SYARIAH_MANDIRI | 6059 | 9 |
| CIMB | VIRTUAL_ACCOUNT_BANK_CIMB | 1899 | 9 |
| BRI | VIRTUAL_ACCOUNT_BRI | 13925 | 0 |
| BTN | VIRTUAL_ACCOUNT_BTN | 95962 | 6 |
| BJB | VIRTUAL_ACCOUNT_BJB | 12000 | 0 |
| Sinarmas | VIRTUAL_ACCOUNT_SINARMAS | 8890 | 1 |
| Maybank | VIRTUAL_ACCOUNT_MAYBANK | 78676 | 6 |
| Danamon | VIRTUAL_ACCOUNT_BANK_DANAMON | 8922 | 9 |

### Perubahan di `doku-create-checkout/index.ts`

1. **Tambah `CUSTOMER_NO_PREFIX` map** — mapping channel → prefix digit per bank
2. **Fix `customerNo` generation:**
   ```
   // Sebelum (salah):
   customerNo = String(txHashNum % 100000000).padStart(8, "0")
   // → bisa jadi "47382910" untuk BNI, harusnya mulai "3"

   // Sesudah (benar):
   prefix = CUSTOMER_NO_PREFIX[channel] ?? "0"
   customerNo = prefix + String(txHashNum % 10000000).padStart(7, "0")
   // → "34738291" untuk BNI (prefix "3" ✓)
   ```
3. **Skip SNAP untuk bank tidak di portal** — BCA, Mandiri, Permata, BNC tidak ada di konfigurasi SNAP merchant, langsung gunakan Classic Checkout tanpa mencoba SNAP (hemat round-trip)

### Bank yang Sekarang VA Langsung Muncul
BNI, BSI, CIMB, BRI, BTN, BJB, Sinarmas, Maybank, Danamon

### Bank yang Masih Butuh Buka Link (Classic Checkout)
BCA, Mandiri, Permata, BNC — tidak terdaftar di SNAP merchant portal

### Deploy
Edge function sudah di-deploy ke dev (`mreqldvlkkedcgyxcaon`) saat sesi ini.
Untuk prod deploy ulang jika diperlukan:
```bash
SUPABASE_ACCESS_TOKEN=<token> npx supabase functions deploy doku-create-checkout --project-ref lhizerdgzshgmbygqugu
```

---

## 2. Fix Stok Tidak Kembali dari Transaksi Expired / Dibatalkan

### Root Cause
Status "expired" sebelumnya adalah **frontend-only** — `isTimeExpired` hanya dihitung dari `Date.now() > created_at + 3 jam`. Status DB tetap `pending`, `stock_units.stock_status` tetap `reserved`. POS hanya menampilkan stok dengan `stock_status = "available"`, sehingga stok dari transaksi expired tidak pernah muncul kembali di POS.

### Skenario yang Sebelumnya Tidak Release Stok
| Skenario | Sebelum | Sesudah |
|---|---|---|
| DOKU expired — detail page dibuka saat expired | ✅ Release | ✅ Release |
| DOKU expired — detail page tidak pernah dibuka | ❌ Tidak release | ✅ Release (via sweep) |
| Non-DOKU pending > 3 jam (transfer manual, COD) | ❌ Tidak release | ✅ Release |
| Hapus dari Riwayat Transaksi | ✅ Release | ✅ Release |
| Manual cancel dari detail page | ✅ Release | ✅ Release |

### Perubahan di `RiwayatTransaksiPage.tsx`
Tambah `useEffect` **auto-sweep** yang berjalan saat halaman Riwayat dibuka:
- Query semua `transactions WHERE status = 'pending' AND created_at < (now - 3 jam)`
- Update status → `cancelled` dengan reason "Batas waktu pembayaran habis..."
- Release semua `stock_units` dengan `sold_reference_id IN (ids)` → `stock_status = 'available'`
- Branch-scoped: admin non-super_admin hanya sweep branch-nya sendiri
- Refresh list otomatis setelah sweep

### Perubahan di `TransaksiDetailPage.tsx`
Tambah `useEffect` **auto-cancel non-DOKU** yang berjalan saat detail page dibuka:
- Hanya untuk transaksi non-DOKU (DOKU sudah punya useEffect sendiri)
- Cek `Date.now() > created_at + 3 jam`
- Cancel + release stock jika expired

---

## 3. Fix Fee Admin di Nilai Transaksi (Split Payment)

### Masalah
Section "Nilai Transaksi" menggunakan formula `total - subtotal + discount - shipping...` untuk menghitung biaya admin. Untuk **split payment**, formula ini bisa tidak akurat karena fee tersimpan di `split_channels[i].fee`, bukan diimplisitkan dari selisih total-subtotal.

### Perubahan di `TransaksiDetailPage.tsx`
```tsx
// Sebelum: formula satu untuk semua
const adminFee = transaction.total - transaction.subtotal + ...;

// Sesudah: pisah logika split vs non-split
const adminFee = isSplit
  ? (transaction.split_channels ?? [])
      .reduce((sum, ch) => sum + (ch.include_fee ? (ch.fee ?? 0) : 0), 0)
  : transaction.total - (transaction.subtotal ?? 0) + ...;
```
Juga ditambahkan guard `!adminFee` agar NaN tidak lolos ke render.

---

## 4. UX — Polling VA Lebih Cepat + Pesan Lebih Jelas

### Perubahan polling di `TransaksiDetailPage.tsx`
- **Sebelum:** poll tiap 10 detik
- **Sesudah:** poll langsung saat halaman dibuka, lalu tiap 3 detik selama 30 detik pertama (10 polls), kemudian turun ke 10 detik — berlaku untuk non-split dan split DOKU channel

### Perubahan pesan VA waiting
- **Sebelum:** "Nomor VA akan muncul otomatis setelah pembeli membuka link pembayaran."
- **Sesudah:** spinner animasi + "Sedang menunggu VA… Minta pembeli buka link pembayaran agar VA langsung terbentuk."
- Tombol "Cek Nomor VA" → "Cek Nomor VA Sekarang"
