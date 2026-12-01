# TASK: POS — Duplicate Check, PayLater Address Wilayah, Searchable Dropdown

> Tanggal: 10 April 2026
> File utama: `src/pages/admin/transaksi/POSPage.tsx`

---

## 1. Duplicate Phone/Email Check saat Input Customer Baru

### Masalah
Tidak ada proteksi jika sales input nomor HP atau email yang sudah pernah dipakai customer lain. Satu orang bisa tercatat berkali-kali dengan nama berbeda.

### Solusi
Tambah debounced DB check (500ms) saat sales ketik nomor HP atau email di form guest.

**State baru:**
```ts
const [phoneConflict, setPhoneConflict] = useState<Array<{ name, phone, email, count }>>([]);
const [emailConflict, setEmailConflict] = useState<Array<{ name, phone, email, count }>>([]);
```

**Behavior:**
- Ketik nomor HP (min 8 digit) → query `transactions` by `customer_phone`
- Ketik email → query `transactions` by `customer_email` (case-insensitive)
- Jika ada hasil: muncul warning box kuning dengan daftar nama customer lama + jumlah transaksi
- Klik nama → auto-fill form dengan data customer tersebut
- Input border berubah amber jika conflict ditemukan

---

## 2. Perbaikan Tampilan Search Result Badge

### Masalah
Badge di dropdown hasil pencarian customer menggabungkan label jadi satu: `"Tanpa Akun · 2× Transaksi"` — font terlalu kecil, sulit dibaca.

### Solusi
Pisah jadi 2 badge terpisah:
- `"Tanpa Akun"` — badge abu-abu
- `"2 trx"` — badge amber (hanya tampil jika ada transaksi)

Font dinaikan dari `text-[10px]` ke `text-xs`.

---

## 3. Customer Card Redesign (Card yang Sudah Dipilih)

### Masalah
Font di card customer yang sudah dipilih terlalu tipis, tombol X tidak jelas.

### Perubahan
- Nama: `text-sm font-bold`
- Email/phone: `text-xs font-medium`
- Badge "Customer Terdaftar" / "Tanpa Akun" → pill solid berwarna (hijau / abu)
- Tombol X → diganti teks `"Ganti Customer"` (underline)
- Tambah label status alamat pengiriman di bawah card:
  - `"Belum ada alamat pengiriman"` — neutral
  - `"Alamat pengiriman tersedia"` — positif
  - `"Alamat wajib diisi"` — merah (jika shipping aktif)

---

## 4. Fix Bug: Phone Tidak Tersimpan saat Registered Customer Dipilih

### Masalah
`selectUnified()` untuk tipe "registered" hanya set `regCustomer` (id/name/email). `guestPhone` tidak ter-set. DOKU payload menerima `phone: undefined` → error `"customer.phone is required"`.

### Fix
```ts
// selectUnified — setelah set regCustomer:
setGuestPhone(r.phone ?? "");
setGuestEmail(r.email ?? "");
```

Juga fix `customer_phone` di manual payment flow: sebelumnya `customerType === "guest" ? guestPhone : null` — sekarang selalu `guestPhone || null` untuk semua tipe.

---

## 5. PayLater Supplement Form

### Masalah
Registered customer bisa checkout Akulaku tanpa isi alamat/phone → DOKU error.

### Solusi
Tambah supplement form (kotak oranye) yang muncul **setelah nama + phone diisi** ketika PayLater aktif:

**Tampil saat:** `isPayLater && (regCustomer || (showCustomerForm && guestName.trim() && guestPhone.trim()))`

**Isi form:**
- Checklist field yang belum lengkap
- Field phone (jika kosong)
- Field email (jika kosong)
- Saved addresses quick-pick (untuk registered customer)
- Form alamat wilayah Akulaku (Provinsi → Kota → Kecamatan → Kelurahan → Alamat Jalan → Kode Pos)

**Validasi `canProceed()`** diperbarui: phone + email + alamat wajib untuk semua tipe customer saat PayLater.

---

## 6. PayLater Address — Wilayah Dropdown (bukan plain text)

### Masalah
Form alamat PayLater sebelumnya pakai plain text input untuk Kota dan Provinsi → data tidak terstruktur, rawan typo, nama bisa berbeda dari yang ada di sistem.

### Solusi
State baru untuk PayLater address:
```ts
const [plProvince, setPlProvince] = useState<string | null>(null);
const [plProvinceName, setPlProvinceName] = useState("");
const [plRegency, setPlRegency] = useState<string | null>(null);
const [plRegencyName, setPlRegencyName] = useState("");
const [plDistrict, setPlDistrict] = useState<string | null>(null);
const [plDistrictName, setPlDistrictName] = useState("");
const [plVillage, setPlVillage] = useState<string | null>(null);
const [plVillageName, setPlVillageName] = useState("");
```

Hook wilayah terpisah dari shipping:
```ts
const { data: plRegencies } = useRegencies(plProvince);
const { data: plDistricts } = useDistricts(plRegency);
const { data: plVillages } = useVillages(plDistrict);
```

DOKU payload diupdate:
```ts
dokuPayload.customerCity = plRegencyName || undefined;
dokuPayload.customerState = plProvinceName || undefined;
```

Komponen `PayLaterAddressForm` dibuat sebagai standalone component di atas `POSPage` agar bisa dipakai di dua tempat (supplement form & inline form jika dibutuhkan).

---

## 7. Shipping Address Mode — Pilihan Sumber Alamat

### Masalah
Setelah aktifkan pengiriman, user harus input ulang alamat padahal mungkin sudah isi alamat PayLater.

### Solusi
Tambah state `shippingAddressMode: "paylater" | "custom"`.

Saat shipping diaktifkan, tampil pilihan radio-style:
1. **"Sama dengan alamat Akulaku"** — hanya muncul jika PayLater aktif dan alamat PL sudah diisi. Klik → auto-copy semua field (`plProvince*`, `plRegency*`, dll) ke shipping state.
2. **Saved addresses** — jika registered customer punya `customer_addresses` tersimpan di DB. Klik → auto-fill shipping.
3. **"Input alamat lain / berbeda"** — selalu ada, tampilkan form wilayah shipping terpisah.

Helper functions:
- `applyPayLaterToShipping()` — copy PL fields ke shipping state
- `applySavedToPayLater(addr)` — apply saved address ke PayLater fields
- `applySavedToShipping(addr)` — apply saved address ke shipping fields

Saved addresses di-fetch dari `customer_addresses` saat registered customer dipilih:
```ts
useEffect(() => {
  if (!regCustomer) { setSavedAddresses([]); return; }
  supabase.from("customer_addresses").select("*").eq("user_id", regCustomer.id)...
}, [regCustomer]);
```

---

## 8. Searchable Dropdown untuk Semua Wilayah di POS

### Masalah
Semua dropdown Provinsi/Kota/Kecamatan/Kelurahan di POS pakai native `<select>` — tidak ada search, susah untuk daftar panjang (34 provinsi, ratusan kota).

### Solusi
Ganti semua `<select>` dengan `SearchableDropdown` (komponen yang sudah ada di `src/components/shared/SearchableDropdown.tsx`).

**Diterapkan di:**
- `PayLaterAddressForm` komponen — 4 level wilayah
- Shipping section (`shippingAddressMode === "custom"`) — 4 level wilayah

**Konfigurasi:**
- `compact` — height h-9, cocok untuk sidebar
- `align="left"` — panel dropdown terbuka ke kiri (karena form ada di sisi kanan layar)
- `triggerClassName="w-full justify-start"` — full width
- Disabled state: `opacity-50 pointer-events-none` saat parent belum dipilih
- Placeholder informatif: `"Pilih kota/kab"` atau `"Pilih provinsi dulu"` tergantung state parent

---

## State yang Ditambahkan (ringkasan)

| State | Tipe | Fungsi |
|---|---|---|
| `plProvince` | `string \| null` | Kode provinsi alamat PayLater |
| `plRegency` | `string \| null` | Kode kota/kab alamat PayLater |
| `plDistrict` | `string \| null` | Kode kecamatan alamat PayLater |
| `plVillage` | `string \| null` | Kode kelurahan alamat PayLater |
| `plProvinceName` dll | `string` | Nama untuk tiap level PayLater |
| `shippingAddressMode` | `"paylater" \| "custom"` | Mode sumber alamat shipping |
| `savedAddresses` | `SavedAddress[]` | Alamat tersimpan customer terdaftar |
| `phoneConflict` | `Array<...>` | Hasil cek duplikat nomor HP |
| `emailConflict` | `Array<...>` | Hasil cek duplikat email |

---

## File yang Diubah

- `src/pages/admin/transaksi/POSPage.tsx` — semua perubahan di atas
