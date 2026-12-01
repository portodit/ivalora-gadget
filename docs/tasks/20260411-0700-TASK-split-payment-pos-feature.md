# TASK: POS — Fitur Split Payment (Bayar Bertahap Multi-Kanal)

**Tanggal:** 2026-04-11
**File utama:** `src/pages/admin/transaksi/POSPage.tsx`
**Status:** ✅ Selesai

---

## Latar Belakang

Customer ingin bayar dengan lebih dari satu metode pembayaran — misalnya sebagian via Transfer BNI, sisanya via Akulaku PayLater. Fitur ini memungkinkan kasir membagi total transaksi ke beberapa kanal pembayaran (maks 3 kanal).

---

## Perubahan POSPage.tsx

### State Baru
```ts
const [isSplitPayment, setIsSplitPayment] = useState(false);
const [splitChannels, setSplitChannels] = useState<SplitChannelInput[]>([
  { id: 1, mode: "online", dokuKey: "", manualId: "", nominal: 0, fee: 0, includesFee: false },
]);
```

### Type SplitChannelInput
```ts
type SplitChannelInput = {
  id: number;
  mode: "online" | "manual";
  dokuKey: string;        // key DOKU_METHODS jika mode online
  manualId: string;       // payment_methods.id jika mode manual
  nominal: number;        // nominal yang dibayar customer (belum termasuk fee)
  fee: number;            // fee admin untuk kanal ini
  includesFee: boolean;   // jika true, fee sudah termasuk dalam nominal
};
```

### UI Split Payment
- Toggle "Bayar Bertahap" muncul di section metode pembayaran
- Saat aktif: tampil card per kanal (maks 3) dengan:
  - Pilihan mode: DOKU Online / Manual
  - SearchableDropdown untuk memilih metode spesifik
  - Input nominal dengan validasi
  - Toggle "termasuk fee" per kanal
  - Summary sisa yang belum dialokasikan
- Kanal ke-2 dan ke-3 muncul saat kanal sebelumnya sudah diisi
- Header kanal ke-2/ke-3 menampilkan sisa tagihan: `Sisa: Rp X.XXX`

### Kalkulasi Fee
```ts
const effectiveFee = includesFee ? 0 : fee;
const grandTotal = channels.reduce((sum, c) => sum + c.nominal + effectiveFee, 0);
```

Fee admin dihitung di luar nominal — tidak masuk ke nominal channel, tapi masuk ke `grandTotal`.

### Penyimpanan ke DB
```ts
payment_method_name: `Split: ${splitLabel}`
// splitLabel = "Transfer BNI Rp6.000 | Akulaku Rp4.001" (tanpa fee)

split_channels: channelsData.map(c => ({
  idx: c.idx,
  type: c.type,          // "doku" | "manual"
  method_key: ...,
  method_name: ...,
  nominal: c.nominal,
  fee: c.fee,
  include_fee: c.includesFee,
  status: "pending",
  // DOKU fields null saat create, diisi oleh edge function
}))
```

### PayLater dalam Split
Jika salah satu kanal split pakai PayLater (Akulaku, Kredivo, Indodana, BRI Ceria):
- `effectiveIsPayLater` tetap true
- Form alamat Akulaku tetap wajib muncul
- `splitHasPayLater` computed dari `splitChannels`

---

## Fix Bug

### Form alamat PayLater tidak muncul saat split
`effectiveIsPayLater = !isSplitPayment ? isPayLater : splitHasPayLater`

### Fee admin tidak terhitung ke sisa split
Sisa = `total - sum(nominal yang sudah diisi)`. Fee tidak masuk ke nominal, tapi tetap dihitung di grand total.

### Guest preview card muncul saat bukan split
Guard `!isSplitPayment` ditambahkan di beberapa conditional.

---

## File Terdampak
- `src/pages/admin/transaksi/POSPage.tsx`
