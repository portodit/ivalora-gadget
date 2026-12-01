# TASK: Fix Upload Bukti Transfer & Error Transaksi Detail

**Tanggal:** 2026-04-17  
**Status:** ✅ SELESAI  
**Scope:** Frontend (TransaksiDetailPage) + VPS Server + Nginx + Faktur

---

## Ringkasan Masalah

Terdapat 4 bug terpisah yang ditemukan saat sesi ini, semua sudah diselesaikan:

1. Upload bukti transfer crash dengan `ReferenceError: setCropImageSrc is not defined`
2. Upload berhasil crop tapi server VPS return 500
3. Gambar bukti transfer return 404 setelah berhasil upload
4. Query detail transaksi return 400 karena kolom tidak ada di DB
5. *(Bonus)* PDF faktur tidak include halaman Syarat & Ketentuan

---

## Bug 1 — ReferenceError: setCropImageSrc is not defined

**File:** `src/pages/admin/transaksi/TransaksiDetailPage.tsx`

**Root cause:**  
`handleUploadProof` memanggil `setCropImageSrc` dan `setCropModalOpen` yang tidak pernah dideklarasikan sebagai state. `ImageCropModal` juga tidak di-import maupun di-render.

**Fix:**
- Tambah state: `cropImageSrc`, `cropModalOpen`
- Hapus `setCropTargetIdx(null)` — tidak relevan untuk proof upload
- Import `ImageCropModal` dari `@/components/shared/ImageCropModal`
- Render `<ImageCropModal>` di JSX dengan `onCropComplete={executeUploadProof}` dan `aspect={4/3}`

**Commit:** `7e4e76c`

---

## Bug 2 — VPS Upload Server 500: Cannot use same file for input and output

**File:** `/home/ivalora/upload-service/server.js` (VPS)  
**Backup:** `docs/tasks/server-vps-final.js`

**Root cause:**  
`ImageCropModal` menghasilkan file blob dengan nama `cropped.webp`. Multer menyimpannya sebagai `uuid.webp`. Lalu sharp mencoba convert dari `uuid.webp` ke `uuid.webp` → input dan output path identik → sharp crash.

```
Error: Cannot use same file for input and output
    at Sharp.toFile (...)
```

**Fix:**  
Multer `diskStorage.filename` sekarang selalu simpan file sementara sebagai `uuid.tmp` (bukan ekstensi asli). Sharp kemudian output ke `uuid_baru.webp` — dijamin selalu berbeda path dari input.

```js
// Sebelum
filename: (req, file, cb) => {
  const ext  = path.extname(file.originalname).toLowerCase();
  const name = `${uuidv4()}${ext}`;    // ← bisa .webp
  cb(null, name);
}

// Sesudah
filename: (req, file, cb) => {
  cb(null, `${uuidv4()}.tmp`);          // ← selalu .tmp
}
```

**Commit:** `58f8e76`  
**Deploy:** Langsung ke VPS via SSH + `pm2 restart ivalora-upload`

---

## Bug 3 — Nginx 404 untuk /uploads/*.webp

**File:** `/etc/nginx/sites-enabled/ivalora` (VPS)

**Root cause:**  
Nginx memiliki dua location yang bertabrakan:

```nginx
location /uploads/ {
    alias /var/www/ivalora/uploads/;   ← prefix location
}

location ~* \.(js|css|...|webp)$ {    ← regex location
    expires 1y;
    add_header Cache-Control "public, immutable";
    # TIDAK ada alias/root khusus!
}
```

Dalam nginx, **regex location mengalahkan prefix location**. Karena `.webp` cocok dengan regex, nginx mencoba serve dari `root /var/www/ivalora/dist/` (bukan folder uploads) → file tidak ada → 404.

**Fix:**  
Tambah `^~` pada prefix `/uploads/` agar nginx **berhenti evaluasi regex** saat path cocok:

```nginx
location ^~ /uploads/ {    ← tambah ^~
    alias /var/www/ivalora/uploads/;
    expires 30d;
    add_header Cache-Control "public";
}
```

**Deploy:** Langsung via SSH + `nginx -t && systemctl reload nginx`

---

## Bug 4 — Supabase 400: column stock_units.master_product_id does not exist

**File:** `src/pages/admin/transaksi/TransaksiDetailPage.tsx` baris ~1027

**Root cause:**  
Query `fetchTransaction` memilih kolom `master_product_id` yang tidak ada di tabel `stock_units`. Kolom yang ada hanya `product_id` (FK ke `master_products`).

```typescript
// Sebelum (salah)
.select("id, product_id, master_product_id, master_products(...)")

// Sesudah (benar)
.select("id, product_id, master_products(...)")
```

**Commit:** `f25d70e`

---

## Bug 5 — PDF Faktur Tidak Include Halaman Syarat & Ketentuan

**File:** `src/pages/admin/penjualan/FakturDetailPage.tsx` baris 101

**Root cause:**  
Typo nama kolom. Kode membaca `settingsData.terms_and_conditions` (tidak ada) padahal kolom di `invoice_settings` adalah `terms_json`.

```typescript
// Sebelum (salah — always undefined)
if (!data.terms_snapshot && settingsData.terms_and_conditions) {

// Sesudah (benar)
if (!data.terms_snapshot && settingsData.terms_json) {
```

**Commit:** `0721d36`

---

## Semua Commit Session Ini

| Commit | Fix |
|---|---|
| `a184bfb` | DB trigger stock release on cancel + fix handleCancel pakai sold_reference_id |
| `0721d36` | Fix terms_and_conditions → terms_json di FakturDetailPage |
| `7e4e76c` | Fix setCropImageSrc + ImageCropModal di TransaksiDetailPage |
| `58f8e76` | Fix VPS upload server: multer simpan .tmp bukan ekstensi asli |
| `f25d70e` | Fix master_product_id → product_id di query stock_units |
| VPS direct | Fix nginx ^~ /uploads/ + PM2 restart upload service |
