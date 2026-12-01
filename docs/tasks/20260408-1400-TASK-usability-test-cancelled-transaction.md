# USABILITY TEST: Transaksi Dibatalkan — 2 Skenario

**Tanggal:** 2026-04-08
**Terkait commit:** `22cd978`
**Tujuan:** Memverifikasi tampilan section "Transaksi Dibatalkan" pada dua kondisi berbeda:
1. Dibatalkan manual oleh admin
2. Dibatalkan otomatis karena waktu pembayaran habis (expired)

---

## Persiapan Sebelum Testing

### Akses yang Dibutuhkan
- Login sebagai admin di `http://localhost:8080/admin` (atau domain production)
- Akses ke **Supabase Dashboard → Table Editor → transactions** untuk manipulasi data

### Catatan Penting
Kedua skenario membutuhkan transaksi DOKU yang masih berstatus `pending`. Buat dua
transaksi baru dari POS terlebih dahulu sebelum menjalankan test ini.

---

## Skenario 1: Dibatalkan Manual oleh Admin

### Langkah Persiapan

1. Buka POS (`/admin/pos`)
2. Tambahkan minimal 1 produk ke cart
3. Pilih atau isi data customer
4. Di tab Pembayaran → pilih mode **DOKU** → pilih metode **BCA** (atau VA lain)
5. Klik **Proses Transaksi**
6. Catat **kode transaksi** (contoh: `IVL-XXXXXXXX`) dan **ID transaksi** dari URL

### Langkah Eksekusi Test

1. Buka halaman detail transaksi yang baru dibuat
2. Pastikan status masih `Pending Pembayaran` dan nomor VA sudah tampil
3. Scroll ke bawah → klik tombol **Batalkan Transaksi** (tombol merah di bagian bawah)
4. Pilih alasan dari daftar yang tersedia (contoh: pilih **"Customer tidak jadi beli"**)
5. Klik **Ya, Batalkan**

### Hasil yang Diharapkan

Setelah dibatalkan, halaman akan reload dan section notice harus tampil:

```
┌─────────────────────────────────────────────────────────────┐
│ 🔴 Transaksi Dibatalkan                                     │  ← text-sm font-semibold
│    Pembayaran DOKU sudah dinonaktifkan. Stok unit telah...  │  ← text-xs
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Alasan Pembatalan          [Oleh Admin] (badge)    │   │  ← badge merah
│  │  Customer tidak jadi beli                           │   │  ← text-xs
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

**Checklist verifikasi:**
- [ ] Section merah muncul di atas card transaksi
- [ ] Judul "Transaksi Dibatalkan" font-nya `text-sm font-semibold` (lebih besar dari sebelumnya)
- [ ] Deskripsi di bawah judul `text-xs` (bukan `text-[10px]`)
- [ ] White box (bg putih/background) muncul di dalam section merah
- [ ] Header white box menampilkan "Alasan Pembatalan" di kiri
- [ ] Badge **"Oleh Admin"** warna **merah** di kanan
- [ ] Isi white box menampilkan teks alasan yang dipilih: `"Customer tidak jadi beli"`
- [ ] Tombol Batalkan, Buat Ulang, Kirim WA semua hilang/disabled
- [ ] Status badge di header berubah menjadi "Dibatalkan"
- [ ] Stok unit yang ada di transaksi kembali ke status "Tersedia" di halaman Stok Produk

### Verifikasi Database (Opsional)

Buka Supabase Dashboard → Table Editor → `transactions` → filter by `id`.
Pastikan:
- `status` = `cancelled`
- `cancellation_reason` = `Customer tidak jadi beli`

---

## Skenario 2: Dibatalkan Otomatis karena Waktu Habis

> **Apakah bisa manipulasi waktu?** → **Ya, bisa.** Caranya dengan mengubah kolom
> `doku_expired_date` di database ke waktu yang sudah lewat. Lihat langkah di bawah.

### Langkah Persiapan

1. Buat transaksi DOKU baru dari POS (sama seperti Skenario 1 langkah 1–6)
2. Catat **ID transaksi** dari URL (format UUID)
3. Buka **Supabase Dashboard → SQL Editor**
4. Jalankan query berikut untuk memundurkan expired date ke 1 menit lalu:

```sql
UPDATE transactions
SET doku_expired_date = NOW() - INTERVAL '1 minute'
WHERE id = 'GANTI_DENGAN_ID_TRANSAKSI_KAMU'
  AND status = 'pending';
```

Contoh nyata:
```sql
UPDATE transactions
SET doku_expired_date = NOW() - INTERVAL '1 minute'
WHERE id = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890'
  AND status = 'pending';
```

5. Klik **Run** (atau Ctrl+Enter)
6. Pastikan output: `1 row updated`

### Langkah Eksekusi Test

1. Buka halaman detail transaksi yang sudah dimanipulasi waktu-nya
2. **Jangan klik apapun** — biarkan halaman load
3. Auto-cancel dipicu saat halaman dimuat: useEffect memeriksa `dokuExpiry` vs `Date.now()`
4. Dalam 1–2 detik, toast notification harus muncul:
   > "Transaksi dibatalkan otomatis — Link pembayaran DOKU sudah kedaluwarsa. Stok unit dikembalikan ke tersedia."
5. Halaman otomatis refresh

### Hasil yang Diharapkan

Setelah auto-cancel terpicu, section notice harus tampil:

```
┌─────────────────────────────────────────────────────────────┐
│ 🔴 Transaksi Dibatalkan                                     │
│    Pembayaran DOKU sudah dinonaktifkan. Stok unit telah...  │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Alasan Pembatalan    [Otomatis · Waktu Habis] (🟡) │   │  ← badge amber/kuning
│  │  Batas waktu pembayaran habis. Transaksi             │   │
│  │  dibatalkan otomatis oleh sistem.                    │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

**Checklist verifikasi:**
- [ ] Toast "Transaksi dibatalkan otomatis" muncul saat halaman dimuat
- [ ] Section merah muncul setelah auto-refresh
- [ ] White box muncul di dalam section merah
- [ ] Badge **"Otomatis · Waktu Habis"** warna **amber/kuning** (bukan merah)
- [ ] Isi white box: `"Batas waktu pembayaran habis. Transaksi dibatalkan otomatis oleh sistem."`
- [ ] Tombol-tombol aksi (Batalkan, Buat Ulang) hilang/hidden
- [ ] Tombol "Buat Ulang Pembayaran" **tidak muncul** (karena sudah cancelled, bukan sekadar expired pending)
- [ ] Stok kembali ke tersedia

### Verifikasi Database (Opsional)

Buka Supabase → Table Editor → `transactions` → filter by `id`.
Pastikan:
- `status` = `cancelled`
- `cancellation_reason` = `Batas waktu pembayaran habis. Transaksi dibatalkan otomatis oleh sistem.`

---

## Perbandingan Visual Kedua Skenario

| Elemen | Skenario 1 (Manual) | Skenario 2 (Waktu Habis) |
|---|---|---|
| Badge warna | Merah | Amber / Kuning |
| Badge teks | "Oleh Admin" | "Otomatis · Waktu Habis" |
| Isi alasan | Pilihan admin (mis. "Customer tidak jadi beli") | "Batas waktu pembayaran habis. Transaksi dibatalkan otomatis oleh sistem." |
| Dipicu oleh | Tombol "Batalkan Transaksi" oleh admin | `useEffect` auto-cancel saat halaman dimuat |
| Stok dirilis | Ya | Ya |

---

## Edge Cases yang Perlu Diperhatikan

### Transaksi Lama (Sebelum Fix Ini)
Transaksi yang sudah `cancelled` sebelum commit `22cd978` mungkin memiliki
`cancellation_reason = null`. Pada kasus ini:
- White box tetap muncul
- Badge: "Oleh Admin" (default fallback)
- Isi: "Tidak ada catatan alasan pembatalan."

Ini adalah behavior yang benar — tidak ada yang perlu dikhawatirkan untuk data lama.

### DOKU vs Non-DOKU Cancelled
- Untuk transaksi manual (non-DOKU): teks deskripsi berbeda: "Transaksi ini telah dibatalkan. Stok unit telah dikembalikan ke tersedia."
- White box alasan tetap muncul dengan logika yang sama

---

## Yang TIDAK Perlu Dikerjakan Replit

Semua perubahan sudah ada di GitHub (commit `22cd978`). Replit hanya perlu **pull / sync**
perubahan di `src/pages/admin/transaksi/TransaksiDetailPage.tsx`.

Perubahan teknis yang perlu di-mirror (lihat commit diff):
1. Konstanta `DOKU_EXPIRED_REASON` di level modul
2. Auto-cancel useEffect → tambah `cancellation_reason: DOKU_EXPIRED_REASON`
3. Variabel `isCancelledByExpiry`, `cancellationTypeLabel`, `cancellationReason`
4. Redesign blok `{isTerminal && (...)}` — notice section baru dengan white box
