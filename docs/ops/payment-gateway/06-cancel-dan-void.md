# 06 — Cancel & Void Transaksi DOKU

---

## Alur Cancel di Dashboard

```
Admin klik "Batalkan Transaksi"
    ↓
1. Frontend panggil doku-void-checkout (fire and forget)
2. Supabase UPDATE transactions SET status = "cancelled"
3. Supabase UPDATE stock_units SET stock_status = "available"
4. Toast "Transaksi dibatalkan & stok dirilis"
```

Void DOKU (step 1) tidak memblokir cancel di DB — jika void gagal, cancel di sistem tetap berjalan.

---

## SNAP Direct VA — Bisa Di-void ✅

### Syarat
- `doku_va_number` ada di DB
- `doku_token_id` format: `{customerNo}|{channel}` (ex: `517089831234|VIRTUAL_ACCOUNT_BNI`)
- `doku_payment_url` = NULL (artinya murni SNAP, bukan Checkout)

### Endpoint
```
DELETE {baseUrl}/virtual-account/v2.0/delete-payment-code
```

### Body
```json
{
  "partnerServiceId": "98829172",
  "customerNo": "517089831234",
  "virtualAccountNo": "98829172517089831234",
  "trxId": "TRX-20260409-8426",
  "additionalInfo": { "channel": "VIRTUAL_ACCOUNT_BNI" }
}
```

### Hasil
- 200/responseCode 2002600 → VA berhasil dihapus, customer tidak bisa bayar lagi
- 404 → VA sudah expired atau tidak ditemukan → dianggap sukses

---

## Checkout Link — TIDAK Bisa Di-void ❌

DOKU Classic Checkout API **tidak memiliki endpoint cancel/void**.

### Yang terjadi:
| Kondisi | Hasil |
|---------|-------|
| Admin cancel di dashboard | Status DB: `cancelled`, stok kembali `available` |
| VA masih aktif di DOKU | Link DOKU tetap bisa diakses sampai `doku_expired_date` |
| Customer tetap transfer | Uang diterima DOKU, tapi **doku-callback diabaikan** (status tidak berubah ke paid) |
| Customer bayar setelah expired | DOKU tolak pembayaran otomatis |

### Mitigasi risiko
1. **doku-callback** sudah ada guard: jika `status = "cancelled"` → callback diabaikan
2. VA expired otomatis sesuai `doku_expired_date` (biasanya 3 jam dari dibuat)
3. Admin perlu aware: jika cancel transaksi Checkout yang masih aktif → hubungi customer untuk tidak transfer

---

## Kenapa SNAP Lebih Baik untuk Cancel

| Fitur | SNAP Direct VA | Checkout Link |
|-------|---------------|---------------|
| Cancel via API | ✅ Ya (`delete-payment-code`) | ❌ Tidak |
| VA number langsung tersedia | ✅ Ya | ❌ Tidak (polling) |
| Customer redirect ke DOKU | ❌ Tidak perlu | ✅ Wajib |

**Itulah mengapa semua transaksi bank VA sekarang dipaksa lewat SNAP (tidak ada fallback ke Checkout).**

---

## Identifikasi Tipe Transaksi di DB

```sql
-- Transaksi SNAP (bisa di-void)
SELECT * FROM transactions
WHERE doku_va_number IS NOT NULL
  AND doku_payment_url IS NULL;

-- Transaksi Checkout (tidak bisa di-void)
SELECT * FROM transactions
WHERE doku_payment_url IS NOT NULL;
```
