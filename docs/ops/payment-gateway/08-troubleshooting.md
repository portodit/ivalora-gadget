# 08 — Troubleshooting DOKU

---

## Error: SNAP VA 404 saat buat transaksi

**Gejala:** Error `SNAP VA error (HTTP 404 channel=VIRTUAL_ACCOUNT_BCA)` dengan pesan `No static resource virtual-account/v2.0/payment-code`

**Penyebab paling umum:**
1. **Sandbox**: Endpoint SNAP VA `/virtual-account/v2.0/payment-code` belum diaktifkan untuk merchant test ini
2. **Production**: `partnerServiceId` salah atau belum didaftarkan ke DOKU untuk bank tersebut
3. `DOKU_PARTNER_SERVICE_ID` env var kosong/salah untuk bank yang tidak ada di tabel hard-coded

**Perilaku sistem (diperbarui 2026-04-09):**
- Jika SNAP gagal dengan error apapun (termasuk 404) → **otomatis fallback ke Checkout API** di semua environment
- Log peringatan akan muncul: `SNAP unavailable → fallback to Checkout API`
- Transaksi tetap bisa dibuat, tapi VA number tidak tersedia langsung (pakai link Checkout)

**Root Cause — `No static resource virtual-account/v2.0/payment-code`:**
Error ini berarti endpoint SNAP VA **belum diaktifkan** untuk merchant ini di DOKU.
Ini bukan masalah credential — tapi hak akses endpoint.

**Solusi permanen (agar SNAP bisa aktif):**
1. Hubungi DOKU support: https://help.doku.com atau email ke support@doku.com
2. Minta aktivasi fitur **SNAP Virtual Account** untuk Client ID `BRN-0280-...`
3. Setelah DOKU konfirmasi SNAP aktif, hapus fallback di `doku-create-checkout/index.ts` (baris dengan komentar `Contact DOKU support`)

**Status saat ini:** Transaksi jalan via Checkout (fallback aktif), SNAP belum bisa dipakai.

---

## Error: SNAP Token (401/403)

**Gejala:** `SNAP token error (401)` atau `Unauthorized`

**Penyebab:**
1. `DOKU_PRIVATE_KEY` tidak valid atau format salah
2. `DOKU_CLIENT_ID` tidak cocok dengan private key
3. Timestamp terlalu jauh dari waktu DOKU (clock drift)

**Solusi:**
1. Pastikan private key dalam format PKCS8 (bukan PKCS1)
2. Cek `DOKU_ENV` = `production` atau `sandbox` → pastikan credential yang dipakai sesuai
3. Verifikasi via DOKU dashboard bahwa credential masih aktif

---

## VA Number "Menunggu..." di Dashboard

**Gejala:** Transaksi dibuat, tapi VA number tidak muncul

**Kemungkinan penyebab:**
1. Transaksi lama (sebelum 2026-04-09) yang dibuat via Checkout, bukan SNAP → VA number tidak tersedia langsung
2. `doku-check-order` belum dipanggil atau gagal fetch

**Solusi:**
- Klik tombol "Cek Status Pembayaran" untuk trigger polling manual
- Sistem auto-poll setiap 10 detik — tunggu sebentar
- Cek Supabase Edge Function logs untuk error di `doku-check-order`

**Bug yang sudah diperbaiki (2026-04-09):**
Fungsi `doku-check-order` tidak mengekstrak VA number dari Classic API response karena path yang salah. Sudah diperbaiki — sekarang cek `json.virtual_account_info.virtual_account_number`.

---

## doku-callback Tidak Menerima Notifikasi

**Gejala:** Customer sudah bayar tapi status tidak berubah ke "Lunas"

**Langkah debug:**
1. Cek Supabase Edge Function logs: `doku-callback`
2. Pastikan `notification_url` di request DOKU mengarah ke: `https://mreqldvlkkedcgyxcaon.supabase.co/functions/v1/doku-callback`
3. Klik "Cek Status Pembayaran" di dashboard → ini pakai `doku-check-order` yang bisa trigger update manual

**Cek via DOKU Dashboard:**
- Login ke https://dashboard.doku.com
- Cek transaction log untuk `invoice_number` yang bersangkutan
- Lihat apakah callback berhasil atau gagal dari sisi DOKU

---

## Transaksi Stuck di "Menunggu" Setelah Expired

**Gejala:** `doku_expired_date` sudah lewat tapi status masih `pending`

**Penjelasan:** Sistem ada auto-cancel di `TransaksiDetailPage.tsx` yang akan otomatis set status ke `cancelled` saat halaman detail transaksi dibuka dan waktu sudah expired.

**Jika tidak auto-cancel:**
- Transaksi hanya di-cancel otomatis saat **halaman detail dibuka** (ada useEffect yang cek waktu)
- Untuk cancel massal tanpa buka satu-satu → perlu Supabase Function atau cron job

**SQL manual untuk cancel expired:**
```sql
UPDATE transactions
SET status = 'cancelled',
    cancellation_reason = 'Batas waktu pembayaran habis. Transaksi dibatalkan otomatis oleh sistem.'
WHERE status = 'pending'
  AND doku_expired_date < NOW()
  AND payment_method_name ILIKE '%doku%';
```

---

## Signature Error di Callback

**Gejala:** `doku-callback` menolak request dengan error signature

**Solusi:**
1. Pastikan `DOKU_SECRET_KEY` benar dan sama dengan yang di DOKU dashboard
2. Jika `DOKU_ENV=production`, pastikan menggunakan `DOKU_PROD_SECRET_KEY` bukan sandbox key
3. Cek format signature di DOKU docs: https://developers.doku.com/get-started-with-doku-api/signature-component
