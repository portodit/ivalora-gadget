# 01 — Arsitektur Overview Payment Gateway

## Flow Pembayaran (Ringkas)

```
Admin POS → buat transaksi → doku-create-checkout
     ↓
[bank VA dipilih?]
     ├── YA → SNAP Direct VA → VA number langsung tampil di dashboard
     └── TIDAK (e-wallet dll) → Checkout Link → customer klik link DOKU

Customer bayar
     ↓
DOKU → kirim webhook → doku-callback → update status DB → update stok

Admin lihat status di dashboard (polling setiap 10s via doku-check-order)
     ↓
Admin cancel? → doku-void-checkout → SNAP: delete VA | Checkout: VA expired natural
```

---

## Dua Jalur Pembayaran

### Jalur 1: SNAP Direct VA (Utama)
Digunakan untuk semua transaksi bank VA (BNI, BCA, Mandiri, dll)

**Keunggulan:**
- VA number langsung diketahui saat transaksi dibuat → tampil di dashboard tanpa menunggu
- Bisa di-cancel/void via API (`doku-void-checkout`)
- Customer tidak perlu keluar dari flow admin

**Data yang disimpan di DB:**
- `doku_va_number` → nomor VA yang harus ditransfer
- `doku_token_id` → format: `customerNo|VIRTUAL_ACCOUNT_BNI` (untuk keperluan void)
- `doku_expired_date` → waktu kedaluwarsa VA (format: `YYYY-MM-DDTHH:mm:ss+07:00`)
- `doku_payment_url` → **NULL** (tidak ada untuk jalur SNAP)

### Jalur 2: Checkout Link (Fallback)
Digunakan untuk e-wallet (OVO, Dana, GoPay), QRIS, atau multi-channel

**Keterbatasan:**
- VA number tidak diketahui sampai customer interaksi di halaman DOKU
- **Tidak bisa di-cancel via API** — VA expired natural sesuai `doku_expired_date`
- Customer harus klik link DOKU (redirect)

**Data yang disimpan di DB:**
- `doku_payment_url` → link checkout DOKU
- `doku_token_id` → token DOKU (bukan format customerNo|channel)
- `doku_expired_date` → waktu kedaluwarsa
- `doku_va_number` → biasanya NULL saat dibuat, diisi polling jika customer sudah pilih bank

---

## Komponen Sistem

```
supabase/functions/
├── doku-create-checkout/   ← Entry point, pilih jalur SNAP/Checkout
├── doku-callback/          ← Webhook handler (DOKU → sistem)
├── doku-check-order/       ← Polling status (admin klik "Cek Status")
└── doku-void-checkout/     ← Cancel/void VA saat transaksi dibatalkan

src/pages/admin/transaksi/
└── TransaksiDetailPage.tsx ← UI tampilan VA + countdown + polling otomatis
```

---

## Database Fields (tabel `transactions`)

| Field | SNAP VA | Checkout |
|-------|---------|----------|
| `doku_va_number` | ✅ Langsung tersedia | Biasanya NULL |
| `doku_payment_url` | NULL | ✅ URL checkout |
| `doku_token_id` | `customerNo\|channel` | Token DOKU |
| `doku_expired_date` | Format ISO+07:00 | Format ISO+07:00 |

---

## Environment Variables

Lihat `07-env-secrets.md` untuk daftar lengkap.

Kunci utama:
- `DOKU_ENV` = `production` atau `sandbox`
- `DOKU_CLIENT_ID` / `DOKU_SECRET_KEY` / `DOKU_PRIVATE_KEY` (sandbox)
- `DOKU_PROD_CLIENT_ID` / `DOKU_PROD_SECRET_KEY` / `DOKU_PROD_PRIVATE_KEY` (production)
