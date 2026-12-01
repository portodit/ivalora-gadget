# MUST-READ: DOKU Direct VA API — Implementasi Lengkap

**Tanggal:** 2026-04-08
**Status:** ✅ SUDAH DIKERJAKAN — edge function sudah di-deploy ke production, frontend sudah dipush ke GitHub
**Commit:** `4f33963` (branch `main`)
**Deployed:** Supabase Edge Function `doku-create-checkout` — project `mreqldvlkkedcgyxcaon`
**Menutup brief lama:** `20260406-0500-MUST-READ-doku-va-number-pending-backend.md` (sudah selesai)

---

## Latar Belakang Masalah

Sebelumnya, ketika admin membuat transaksi dengan metode Virtual Account (BCA, BNI, BRI, dst.),
DOKU Checkout API (`/checkout/v1/payment`) hanya mengembalikan `payment_url` — sebuah link halaman
checkout DOKU yang harus dibuka oleh customer. Nomor Virtual Account baru muncul **setelah customer
membuka link tersebut**. Akibatnya, admin tidak bisa langsung melihat nomor VA di halaman detail
transaksi, dan tidak bisa menyalin/mengirimkan nomor VA ke customer via WhatsApp.

## Solusi yang Diimplementasi

Untuk transaksi yang menggunakan **satu metode Virtual Account tunggal** (bukan "Semua Metode"),
edge function sekarang menggunakan **DOKU Direct VA API** (`POST /virtual-accounts/v2/payment-code`)
alih-alih Checkout API. Direct VA API langsung mengembalikan nomor Virtual Account dalam response,
sehingga nomor VA tersimpan di database dan tampil di dashboard tanpa perlu customer membuka link
apapun terlebih dahulu.

Untuk metode **non-VA** (e-wallet, paylater, QRIS, Alfamart/Indomaret, Kartu Kredit, atau "Semua
Metode"), alur tetap menggunakan Checkout API seperti sebelumnya.

---

## Perubahan Teknis Lengkap

### 1. Supabase Edge Function: `doku-create-checkout`

**File:** `supabase/functions/doku-create-checkout/index.ts`
**Status:** Sudah di-deploy ke Supabase production

#### Penambahan: Konstanta `VA_DIRECT_METHODS`

Set yang mendefinisikan seluruh channel VA yang mendukung Direct VA API:

```ts
const VA_DIRECT_METHODS = new Set([
  "VIRTUAL_ACCOUNT_BCA",
  "VIRTUAL_ACCOUNT_BNI",
  "VIRTUAL_ACCOUNT_BRI",
  "VIRTUAL_ACCOUNT_BANK_MANDIRI",
  "VIRTUAL_ACCOUNT_BANK_SYARIAH_MANDIRI",
  "VIRTUAL_ACCOUNT_BANK_PERMATA",
  "VIRTUAL_ACCOUNT_BANK_CIMB",
  "VIRTUAL_ACCOUNT_BANK_DANAMON",
  "VIRTUAL_ACCOUNT_BTN",
  "VIRTUAL_ACCOUNT_MAYBANK",
  "VIRTUAL_ACCOUNT_BNC",
  "VIRTUAL_ACCOUNT_SINARMAS",
  "VIRTUAL_ACCOUNT_DOKU",
]);
```

#### Penambahan: Fungsi `createDirectVA()`

Fungsi baru yang memanggil DOKU Direct VA API. Menggunakan mekanisme signature HMAC-SHA256 yang
sama dengan Checkout API, tetapi request target berbeda (`/virtual-accounts/v2/payment-code`) dan
struktur body berbeda.

**Request body yang dikirim ke DOKU:**
```json
{
  "order": {
    "invoice_number": "IVL-XXXXXXXX",
    "amount": 15000000,
    "currency": "IDR",
    "line_items": [
      { "id": "1", "name": "iPhone 15 Pro Max 256GB", "quantity": 1, "price": 15000000 }
    ]
  },
  "virtual_account_info": {
    "billing_type": "FIX_BILL",
    "expired_time": 180,
    "reusable_status": false,
    "info1": "IVALORA GADGET",
    "info2": "IVL-XXXXXXXX",
    "info3": ""
  },
  "customer": {
    "name": "Nama Customer",
    "email": "customer@email.com",
    "phone": "08123456789"
  },
  "additional_info": {
    "channel": "VIRTUAL_ACCOUNT_BCA",
    "notification_url": "https://[supabase-url]/functions/v1/doku-callback",
    "success_redirect_url": "https://ivalora-gadget.replit.app/admin/transaksi/[id]"
  }
}
```

**Response dari DOKU yang diambil:**
- `virtual_account_info.virtual_account_number` → nomor VA yang langsung disimpan ke DB
- `virtual_account_info.expired_date` → tanggal kedaluwarsa VA

Jika response tidak mengandung `virtual_account_number`, fungsi melempar error.

#### Perubahan: Logic Utama `Deno.serve()` — Branching VA vs Checkout

Setelah parse request body, ada deteksi otomatis:

```ts
const singleVaMethod = paymentMethodTypes?.length === 1 && VA_DIRECT_METHODS.has(paymentMethodTypes[0])
  ? paymentMethodTypes[0] as string
  : null;
```

- Jika `singleVaMethod` ada (truthy) → panggil `createDirectVA()` → return `va_number`, `expired_date` (tanpa `payment_url`)
- Jika `singleVaMethod` null → panggil Checkout API seperti biasa → return `payment_url`, `token_id`, `expired_date`

**Setelah Direct VA sukses**, edge function langsung melakukan PATCH ke tabel `transactions` via
Supabase REST API untuk menyimpan:
```json
{
  "doku_va_number": "80821XXXXXXXXXX",
  "doku_payment_url": null,
  "doku_token_id": null,
  "doku_expired_date": "2026-04-08T18:00:00Z"
}
```

**Response unified** yang dikembalikan ke frontend (dalam `data`):
```ts
{
  payment_url: string | null,   // null untuk Direct VA
  token_id: string | null,      // null untuk Direct VA
  expired_date: string | null,  // tanggal expired dari DOKU
  invoice_number: string,       // kode transaksi
  va_number: string | null,     // nomor VA untuk Direct VA, null untuk Checkout
}
```

---

### 2. Frontend: `src/pages/admin/transaksi/POSPage.tsx`

**Perubahan:** Blok penyimpanan data DOKU ke database setelah order berhasil dibuat.

**Sebelum:**
```ts
if (json.data?.payment_url) {
  await supabase.from("transactions" as never).update({
    doku_payment_url: json.data.payment_url,
    doku_token_id: json.data.token_id ?? null,
    doku_expired_date: json.data.expired_date ?? null,
  } as never).eq("id", txData.id);
}
```

**Sesudah:**
```ts
// Edge function may have already patched (Direct VA case), but update here for safety
await supabase.from("transactions" as never).update({
  doku_payment_url: json.data.payment_url ?? null,
  doku_token_id: json.data.token_id ?? null,
  doku_expired_date: json.data.expired_date ?? null,
  ...(json.data.va_number ? { doku_va_number: json.data.va_number } : {}),
} as never).eq("id", txData.id);
```

**Perbedaan kunci:**
1. Tidak ada kondisi `if (payment_url)` — update selalu dijalankan (null pun disimpan agar kolom bersih)
2. `doku_va_number` ikut disimpan jika `va_number` ada di response
3. `payment_url` disimpan sebagai `null` untuk Direct VA (bukan skip)

---

### 3. Frontend: `src/pages/admin/transaksi/TransaksiDetailPage.tsx`

Tiga area yang diubah untuk mendukung tampilan Direct VA:

#### A. Fungsi `buildWaMessage()` — Pesan WhatsApp

**Tambah parameter `vaNumber?: string | null`** ke fungsi.

Bagian isi pesan sekarang branching:

```ts
const paymentDetail = vaNumber
  ? `Adapun pembayaran yang kakak pilih melalui *${channelName}* bisa diselesaikan dengan transfer ke nomor Virtual Account berikut:\n*${vaNumber}*`
  : `Adapun pembayaran yang kakak pilih melalui *${channelName}* bisa diselesaikan pada link berikut:\n${paymentUrl}`;
```

- Jika Direct VA → pesan berisi nomor VA (bold dengan `*`)
- Jika Checkout → pesan berisi link payment_url seperti sebelumnya

Juga diubah: teks `"link pembayaran aktif hingga"` → `"pembayaran aktif hingga"` (lebih generik untuk VA)

#### B. Variabel `isDokuLinkActive` — Status Aktif Transaksi

**Sebelum:**
```ts
const isDokuLinkActive = !!transaction?.doku_payment_url && !isTerminal
  && (dokuExpiry ? dokuExpiry.getTime() > Date.now() : true);
```

**Sesudah:**
```ts
const isDokuNotExpired = dokuExpiry ? dokuExpiry.getTime() > Date.now() : true;
const isDirectVaTx     = !!transaction?.doku_va_number && !transaction?.doku_payment_url;
const isDokuLinkActive = !isTerminal && isDokuNotExpired && (
  !!transaction?.doku_payment_url || isDirectVaTx
);
```

**Kenapa diubah:** Untuk Direct VA, tidak ada `doku_payment_url` (null). Dengan logika lama,
`isDokuLinkActive` selalu `false` untuk Direct VA, sehingga tombol Cek Status, countdown expiry,
dan fitur auto-cancel tidak berjalan. Sekarang `isDirectVaTx` mendeteksi kasus ini.

**Definisi `isDirectVaTx`:** transaksi dianggap "Direct VA" jika `doku_va_number` ada dan
`doku_payment_url` null/kosong.

#### C. Variabel `canSendWa` dan `buildWaUrl()` — Tombol Kirim WA

**Sebelum:**
```ts
const canSendWa = !!waPhone && !isTerminal && !!transaction?.doku_payment_url;

const buildWaUrl = () => {
  // ...
  const msg = buildWaMessage({
    // ...
    paymentUrl: transaction.doku_payment_url || "",
    expiryDisplay: formatDokuExpiryDisplay(transaction.doku_expired_date),
  });
};
```

**Sesudah:**
```ts
const canSendWa = !!waPhone && !isTerminal && (!!transaction?.doku_payment_url || !!transaction?.doku_va_number);

const buildWaUrl = () => {
  // ...
  const msg = buildWaMessage({
    // ...
    paymentUrl: transaction.doku_payment_url || "",
    vaNumber: transaction.doku_va_number,          // ← tambah ini
    expiryDisplay: formatDokuExpiryDisplay(transaction.doku_expired_date),
  });
};
```

**Kenapa diubah:** Sebelumnya tombol WA hanya aktif jika ada `payment_url`. Untuk Direct VA, tidak
ada URL — nomor VA tetap bisa dikirim via WA. `canSendWa` sekarang juga aktif jika ada
`doku_va_number`. `vaNumber` diteruskan ke `buildWaMessage()` agar isi pesan WA menyebutkan nomor
VA, bukan link.

#### D. `handleRegenerateDoku()` — Buat Ulang Pembayaran

**Sebelum:**
```ts
await supabase.from("transactions" as never).update({
  doku_payment_url: payment_url,
  doku_token_id: token_id,
  doku_expired_date: expired_date,
  ...(va_number ? { doku_va_number: va_number } : {}),
} as never).eq("id", id);
toast({ title: "Link DOKU berhasil dibuat ulang!", description: "Link baru sudah aktif selama 3 jam ke depan." });
```

**Sesudah:**
```ts
await supabase.from("transactions" as never).update({
  doku_payment_url: payment_url ?? null,    // null-safe
  doku_token_id: token_id ?? null,          // null-safe
  doku_expired_date: expired_date ?? null,  // null-safe
  ...(va_number ? { doku_va_number: va_number } : {}),
} as never).eq("id", id);
toast({
  title: va_number ? "Nomor VA berhasil dibuat ulang!" : "Link DOKU berhasil dibuat ulang!",
  description: "Aktif selama 3 jam ke depan.",
});
```

**Kenapa diubah:**
1. `?? null` agar kolom DB tersimpan eksplisit null, bukan undefined (mencegah stale data)
2. Toast title berbeda tergantung Direct VA atau Checkout

---

## Alur Lengkap Setelah Implementasi

### Kasus A: Admin pilih VA tunggal (misal BCA)

```
Admin POS → pilih metode "BCA" → klik Proses
  ↓
Frontend POST ke edge function dengan:
  { paymentMethodTypes: ["VIRTUAL_ACCOUNT_BCA"], ... }
  ↓
Edge function deteksi: singleVaMethod = "VIRTUAL_ACCOUNT_BCA"
  ↓
Edge function POST ke DOKU /virtual-accounts/v2/payment-code
  ↓
DOKU return: { virtual_account_info: { virtual_account_number: "808213456789" } }
  ↓
Edge function PATCH transactions: { doku_va_number: "808213456789", doku_payment_url: null, ... }
  ↓
Edge function return: { payment_url: null, va_number: "808213456789", expired_date: "..." }
  ↓
Frontend update DB lagi (safety): doku_payment_url=null, doku_va_number="808213456789"
  ↓
Redirect ke /admin/transaksi/[id]
  ↓
TransaksiDetailPage tampilkan: nomor VA "808213456789" (langsung, tanpa perlu buka link)
  ↓
Tombol WA aktif → pesan WA berisi: "transfer ke nomor VA berikut: *808213456789*"
```

### Kasus B: Admin pilih e-wallet / QRIS / "Semua Metode"

```
Admin POS → pilih metode "OVO" / "QRIS" / "Semua"
  ↓
Frontend POST ke edge function dengan:
  { paymentMethodTypes: ["EMONEY_OVO"], ... }   (atau tanpa paymentMethodTypes untuk "Semua")
  ↓
Edge function deteksi: singleVaMethod = null (bukan VA)
  ↓
Edge function POST ke DOKU /checkout/v1/payment (Checkout API — sama seperti sebelumnya)
  ↓
DOKU return: { response: { payment: { url: "https://...", token_id: "...", expired_date: "..." } } }
  ↓
Edge function return: { payment_url: "https://...", token_id: "...", va_number: null }
  ↓
Frontend update DB: doku_payment_url="https://...", doku_va_number tidak diubah
  ↓
TransaksiDetailPage tampilkan: link pembayaran DOKU (behavior lama)
  ↓
Tombol WA aktif → pesan WA berisi: "link berikut: https://..."
```

---

## Apa yang PERLU Dilakukan Replit

> **PENTING:** Edge function sudah di-deploy langsung oleh Replit/Claude ke Supabase production.
> Replit **TIDAK perlu** menyentuh edge function. Yang perlu di-mirror adalah perubahan frontend
> di dua file berikut.

### File 1: `src/pages/admin/transaksi/POSPage.tsx`

Cari blok lama ini (sekitar baris 1610):
```ts
// Save DOKU payment data to transaction
if (json.data?.payment_url) {
  await supabase.from("transactions" as never).update({
    doku_payment_url: json.data.payment_url,
    doku_token_id: json.data.token_id ?? null,
    doku_expired_date: json.data.expired_date ?? null,
  } as never).eq("id", txData.id);
}
```

Ganti menjadi:
```ts
// Save DOKU payment data to transaction
// Edge function may have already patched (Direct VA case), but update here for safety
await supabase.from("transactions" as never).update({
  doku_payment_url: json.data.payment_url ?? null,
  doku_token_id: json.data.token_id ?? null,
  doku_expired_date: json.data.expired_date ?? null,
  ...(json.data.va_number ? { doku_va_number: json.data.va_number } : {}),
} as never).eq("id", txData.id);
```

### File 2: `src/pages/admin/transaksi/TransaksiDetailPage.tsx`

#### Perubahan 2a — Fungsi `buildWaMessage()`

Tambah parameter `vaNumber?: string | null` ke signature fungsi:
```ts
function buildWaMessage({
  customerName, salesName, branchName, items, total, discountAmount, discountCode,
  channelName, paymentUrl, vaNumber, expiryDisplay,   // ← tambah vaNumber
}: {
  customerName: string; salesName: string; branchName: string;
  items: TransactionItem[]; total: number; discountAmount: number;
  discountCode: string | null; channelName: string; paymentUrl: string;
  vaNumber?: string | null;   // ← tambah ini
  expiryDisplay: string;
}): string {
```

Di dalam body fungsi, ganti bagian `paymentDetail` lama:
```ts
// HAPUS:
`Adapun pembayaran yang kakak pilih melalui *${channelName}* bisa diselesaikan pada link berikut:\n` +
`${paymentUrl}\n\n` +
`Mohon diperhatikan bahwa link pembayaran aktif hingga *${expiryDisplay}*,`

// GANTI DENGAN:
const paymentDetail = vaNumber
  ? `Adapun pembayaran yang kakak pilih melalui *${channelName}* bisa diselesaikan dengan transfer ke nomor Virtual Account berikut:\n*${vaNumber}*`
  : `Adapun pembayaran yang kakak pilih melalui *${channelName}* bisa diselesaikan pada link berikut:\n${paymentUrl}`;

// Dan di dalam return string:
`${paymentDetail}\n\n` +
`Mohon diperhatikan bahwa pembayaran aktif hingga *${expiryDisplay}*,`
```

#### Perubahan 2b — Variabel DOKU helpers

Ganti:
```ts
const isDokuLinkActive = !!transaction?.doku_payment_url && !isTerminal
  && (dokuExpiry ? dokuExpiry.getTime() > Date.now() : true);
```

Menjadi:
```ts
const isDokuNotExpired = dokuExpiry ? dokuExpiry.getTime() > Date.now() : true;
const isDirectVaTx     = !!transaction?.doku_va_number && !transaction?.doku_payment_url;
// Active = not cancelled/failed/expired AND (has payment_url OR is a Direct VA with va_number)
const isDokuLinkActive = !isTerminal && isDokuNotExpired && (
  !!transaction?.doku_payment_url || isDirectVaTx
);
```

#### Perubahan 2c — `canSendWa` dan `buildWaUrl()`

Ganti:
```ts
const canSendWa = !!waPhone && !isTerminal && !!transaction?.doku_payment_url;
const buildWaUrl = () => {
  if (!transaction || !waPhone) return "#";
  const msg = buildWaMessage({
    customerName: transaction.customer_name || "Kakak",
    salesName: handlerName || user?.email || "Sales",
    branchName: transaction.branches?.name || "Ivalora Gadget",
    items,
    total: transaction.total,
    discountAmount: transaction.discount_amount,
    discountCode: transaction.discount_code,
    channelName: dokuChannelName,
    paymentUrl: transaction.doku_payment_url || "",
    expiryDisplay: formatDokuExpiryDisplay(transaction.doku_expired_date),
  });
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
};
```

Menjadi:
```ts
const canSendWa = !!waPhone && !isTerminal && (!!transaction?.doku_payment_url || !!transaction?.doku_va_number);
const buildWaUrl = () => {
  if (!transaction || !waPhone) return "#";
  const msg = buildWaMessage({
    customerName: transaction.customer_name || "Kakak",
    salesName: handlerName || user?.email || "Sales",
    branchName: transaction.branches?.name || "Ivalora Gadget",
    items,
    total: transaction.total,
    discountAmount: transaction.discount_amount,
    discountCode: transaction.discount_code,
    channelName: dokuChannelName,
    paymentUrl: transaction.doku_payment_url || "",
    vaNumber: transaction.doku_va_number,       // ← tambah ini
    expiryDisplay: formatDokuExpiryDisplay(transaction.doku_expired_date),
  });
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
};
```

#### Perubahan 2d — `handleRegenerateDoku()`

Ganti bagian update dan toast di dalam `handleRegenerateDoku`:
```ts
// SEBELUM:
await supabase.from("transactions" as never).update({
  doku_payment_url: payment_url,
  doku_token_id: token_id,
  doku_expired_date: expired_date,
  ...(va_number ? { doku_va_number: va_number } : {}),
} as never).eq("id", id);
toast({ title: "Link DOKU berhasil dibuat ulang!", description: "Link baru sudah aktif selama 3 jam ke depan." });

// SESUDAH:
await supabase.from("transactions" as never).update({
  doku_payment_url: payment_url ?? null,
  doku_token_id: token_id ?? null,
  doku_expired_date: expired_date ?? null,
  ...(va_number ? { doku_va_number: va_number } : {}),
} as never).eq("id", id);
toast({
  title: va_number ? "Nomor VA berhasil dibuat ulang!" : "Link DOKU berhasil dibuat ulang!",
  description: "Aktif selama 3 jam ke depan.",
});
```

---

## Tidak Perlu Diubah oleh Replit

| Item | Alasan |
|---|---|
| Supabase Edge Function `doku-create-checkout` | Sudah di-deploy langsung via Supabase CLI, tidak perlu mirror |
| Schema DB tabel `transactions` | Kolom `doku_va_number TEXT` sudah ada sebelumnya (brief lama `20260406-0500`) |
| Tampilan nomor VA di TransaksiDetailPage | UI untuk menampilkan `doku_va_number` sudah ada sebelumnya, tidak berubah |
| `DOKU_METHODS` di POSPage | Tidak berubah, channel codes tetap sama |
| `doku-callback` edge function | Tidak diubah, sudah handle status update untuk kedua flow |

---

## Catatan Penting untuk QA / Testing

1. **Test VA tunggal:** Buat transaksi POS dengan metode BCA atau BNI → setelah submit, nomor VA
   harus langsung muncul di halaman detail transaksi TANPA perlu membuka link.

2. **Test e-wallet:** Buat transaksi POS dengan metode OVO atau ShopeePay → harus tetap muncul
   link pembayaran DOKU seperti sebelumnya.

3. **Test "Semua Metode":** Pilih metode "Semua" → harus tetap pakai Checkout API, tampil
   `payment_url`.

4. **Test WA Direct VA:** Jika ada nomor HP customer, tombol WA harus aktif dan isi pesan harus
   menyebut nomor VA (format `*808212345678*`), bukan link URL.

5. **Test WA Checkout:** Untuk e-wallet/QRIS, isi pesan WA tetap berisi link payment_url.

6. **Test Buat Ulang:** Tombol "Buat Ulang Pembayaran" di detail transaksi harus berfungsi untuk
   kedua kasus; toast title berbeda ("Nomor VA berhasil dibuat ulang!" vs "Link DOKU berhasil
   dibuat ulang!").

7. **Test expiry:** Kedua flow menyimpan `doku_expired_date`, sehingga auto-cancel dan countdown
   harus tetap berfungsi untuk Direct VA maupun Checkout.
