# UI Refinement & DOKU Channel Cleanup — Brief

## Tanggal: April 2026

## Ringkasan

Serangkaian perbaikan UI pada halaman POS dan pengaturan pembersihan kanal pembayaran DOKU.

---

## 1. POS Footer Summary Redesign

- Baris summary: `text-sm`, total: `text-lg font-bold`
- Tombol bayar: `h-11`, warning text: `text-xs font-medium`
- Tampilan lebih bersih dan mudah dibaca

## 2. Product Grid — Responsive Columns

- Ganti `grid-cols-4` dengan `auto-fill minmax(140px, 1fr)`
- Kolom menyesuaikan lebar container, bukan lebar layar

## 3. Customer Card Redesign

- Avatar circle `w-10`, nama `text-base font-bold`
- Badge di kanan atas, phone/email sebagai field terpisah dengan icon `Phone` + `Mail`
- "Ganti Customer" jadi styled button

## 4. CartItemRow Redesign

- Icon/text lebih besar
- IMEI field full-width (`flex` bukan `inline-flex`) dengan label "IMEI" + copy-to-clipboard
- Badge + tombol hapus (X) di kanan atas
- "Jadi Nego" dan "Ada Bonus" font diperbesar dari `text-[10px]` ke `text-xs`

## 5. Shipping Address Logic (PayLater)

- `hasPlAddress`, `hasSavedAddresses`, `showShippingRadios` dihitung setelah `isPayLater`
- `useEffect` otomatis apply alamat PayLater ke shipping
- Single Akulaku address → info card, multiple → radio options

## 6. DOKU Channel Cleanup

### Dihapus permanen:
- Section **"Lainnya"** (QRIS, Alfamart, Indomaret, Kartu Kredit, Semua Metode) — dari `DokuChannelSettings` dan `POSPage`

### Di-hide (belum aktif):
- Section **E-Wallet** (OVO, DANA, ShopeePay, LinkAja, DOKU e-Wallet) — dihapus dari tampilan, bisa ditambahkan kembali nanti

### Kanal DOKU aktif sekarang:
- **Virtual Account**: BNI, BRI, BSI, Permata, CIMB, Danamon, BTN, Maybank, BNC, Sinarmas, DOKU
- **PayLater**: Akulaku (satu-satunya yang aktif)

---

## File yang Diubah

| File | Perubahan |
|------|-----------|
| `src/pages/admin/transaksi/POSPage.tsx` | CartItemRow, ProductCard, footer, shipping logic, DOKU channels |
| `src/components/admin/DokuChannelSettings.tsx` | Hapus section other & ewallet |

## Catatan

- Metode pembayaran **manual** (Tunai, Transfer Bank, E-Wallet manual, Lainnya) di `KanalPembayaranPage` **tidak terpengaruh** — itu terpisah dari DOKU
- E-Wallet DOKU bisa diaktifkan kembali dengan menambahkan `ewallet` ke `SECTION_META`, `sections`, `DOKU_CHANNELS_FALLBACK`, dan `DOKU_SECTIONS`
