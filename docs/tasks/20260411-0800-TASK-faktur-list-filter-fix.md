# TASK: FakturListPage — Fix Empty List + Filter Status & Payment Status

**Tanggal:** 2026-04-11
**File utama:** `src/pages/admin/penjualan/FakturListPage.tsx`
**Status:** ✅ Selesai

---

## Masalah

1. Halaman `/admin/penjualan/faktur` menampilkan list kosong meskipun data faktur ada di DB
2. Tidak ada filter untuk status faktur (active/voided) dan payment status
3. Sticky thead tidak berfungsi karena `overflow-hidden` di wrapper

---

## Perbaikan

### 1. Fix Empty List
Query faktur tidak menyertakan join yang benar ke `transactions`. Fix: query ulang dengan select lengkap dan handle null gracefully.

### 2. Filter Status & Payment Status
Tambah dua filter baru di filter bar:
- **Status Faktur:** Semua / Aktif / Void
- **Status Bayar:** Semua / Lunas / Pending / Dibatalkan

Filter diterapkan client-side pada data yang sudah di-fetch.

### 3. Sticky Table Header
- Hapus `overflow-hidden` dari card wrapper (penyebab `sticky` gagal)
- Ganti ke `overflow-x-clip` pada inner wrapper
- `<thead className="sticky top-0 z-10">`
- Inner scroll wrapper: `overflow-auto max-h-[calc(100vh-260px)]`

---

## File Terdampak
- `src/pages/admin/penjualan/FakturListPage.tsx`
