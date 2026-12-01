# [INFO] Perubahan UI Metode Pembayaran — Sudah Diimplementasikan dari Replit

> Tanggal: 2026-04-09
> Dikerjakan oleh: Replit
> File yang diubah: `src/pages/admin/transaksi/TransaksiDetailPage.tsx`
> Tipe: INFO (sudah selesai, tidak perlu action dari Replit)

---

## Perubahan yang Dilakukan

### 1. Nama Bank Dibersihkan (fungsi `cleanBankName`)

Sebelum: label menampilkan raw string dari DOKU, contoh: `DOKU – DOKU – Bank Negara Indonesia (BNI)`

Sesudah: hanya nama bank saja, huruf kapital semua, contoh: `BANK NEGARA INDONESIA`

Fungsi yang ditambahkan:
```ts
function cleanBankName(pmName: string): string {
  let name = pmName;
  name = name.replace(/^doku\s*[-–—]\s*doku\s*[-–—]\s*/i, ""); // hapus prefix DOKU – DOKU –
  name = name.replace(/\s*\([^)]*\)\s*$/, "");                  // hapus suffix (BNI) dll
  name = name.replace(/\s*[-–—]?\s*virtual\s*account\s*/i, "").trim(); // hapus "Virtual Account"
  return name.toUpperCase() || pmName.toUpperCase();
}
```

### 2. Label "Virtual Account" Lebih Besar dan Tebal

Sebelum: `text-xs text-muted-foreground`
Sesudah: `text-lg font-bold text-foreground`

### 3. Tombol "Buka Halaman Pembayaran" Dipindahkan

Sebelum: tombol ada di dalam section "CTA + Nomor Referensi" (bagian bawah)
Sesudah: tombol langsung di bawah box VA Number + Countdown

Label tombol dipersingkat: `Buka Halaman Pembayaran` (tanpa "DOKU")

### 4. Section "Nomor Referensi" Dihapus Seluruhnya

Dihapus: div yang menampilkan `TRX-XXXXXXXX-XXXX` + tombol salin
Alasan: tidak berguna untuk user di halaman ini

---

## Layout Baru Kartu Pembayaran

```
┌─────────────────────────────────────────┐
│ [Logo BNI] BANK NEGARA INDONESIA        │
│            Virtual Account              │ ← lebih besar & tebal
├─────────────────────────────────────────┤
│ [Nomor VA: 9888...] │ SELESAIKAN DALAM  │ ← 1 baris
│                     │ 02 : 59 : 21      │
│                     │ JAM  MENIT  DETIK │
├─────────────────────────────────────────┤
│ [Buka Halaman Pembayaran] ← pindah ke sini
├─────────────────────────────────────────┤
│ Cara Bayar — BNI Virtual Account        │
│   ATM BNI         ∨                     │
│   BNI Mobile Banking ∨                  │
│   BNI Internet Banking ∨               │
├─────────────────────────────────────────┤
│ [Cek Status Pembayaran] [Kirim ke WA]   │
└─────────────────────────────────────────┘
```

---

## Jika Replit Perlu Mengerjakan Ulang / Mengubah File Ini

- Pastikan fungsi `cleanBankName` tetap ada dan dipanggil di `PaymentChannelLogo`
- Jangan kembalikan section "Nomor Referensi" yang sudah dihapus
- Tombol buka pembayaran harus tetap di bawah VA+Countdown, bukan di bagian bawah card
