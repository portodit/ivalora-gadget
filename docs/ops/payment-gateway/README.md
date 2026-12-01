# Payment Gateway — Ivalora Gadget

> Folder ini berisi dokumentasi lengkap integrasi DOKU sebagai payment gateway untuk dashboard admin Ivalora Gadget.
> Semua edge function DOKU ada di: `supabase/functions/doku-*/`

---

## Daftar Dokumen

| File | Isi |
|------|-----|
| `01-arsitektur-overview.md` | Gambaran besar sistem, flow pembayaran, komponen |
| `02-snap-direct-va.md` | SNAP Direct VA — cara kerja, endpoint, error codes |
| `03-checkout-link.md` | Checkout Link (Classic API) — kapan dipakai, limitasi |
| `04-edge-functions.md` | Dokumentasi tiap edge function dan parameternya |
| `05-doku-callback.md` | Webhook dari DOKU — format, verifikasi, flow |
| `06-cancel-dan-void.md` | Pembatalan transaksi — SNAP void vs Checkout limitasi |
| `07-env-secrets.md` | Daftar semua env var dan secret DOKU yang diperlukan |
| `08-troubleshooting.md` | Error umum dan cara mengatasinya |

---

## Prinsip Utama Integrasi

1. **VA Bank → WAJIB lewat SNAP Direct VA** (tidak ada fallback ke Checkout)
2. **E-Wallet / Multi-channel → Checkout API** (satu-satunya opsi)
3. **Semua edge function deploy dengan `--no-verify-jwt`**
4. **Setiap pembatalan transaksi → panggil `doku-void-checkout`**

---

## Quick Reference Edge Functions

| Function | Trigger | Tipe DOKU |
|----------|---------|-----------|
| `doku-create-checkout` | POS buat transaksi | SNAP VA atau Checkout |
| `doku-callback` | Webhook dari DOKU | SNAP + Classic |
| `doku-check-order` | Polling status manual | SNAP Inquiry + Classic Status |
| `doku-void-checkout` | Admin cancel transaksi | SNAP Delete VA |

---

## DOKU API Docs

- **Developer Portal:** https://developers.doku.com
- **SNAP VA Overview:** https://developers.doku.com/accept-payments/direct-api/snap/integration-guide/virtual-account
- **BNI VA:** https://developers.doku.com/accept-payments/direct-api/snap/integration-guide/virtual-account/bni-virtual-account
- **BCA VA:** https://developers.doku.com/accept-payments/direct-api/snap/integration-guide/virtual-account/bca-virtual-account
- **Checkout API:** https://developers.doku.com/accept-payments/doku-checkout/integration-guide
- **Response Codes:** https://developers.doku.com/get-started-with-doku-api/response-code/http-status-and-case-code
