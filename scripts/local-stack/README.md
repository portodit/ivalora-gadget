# Stack lokal IVALORA-GADGET

Supabase Cloud sudah tidak ada (DNS `*.supabase.co` NXDOMAIN), jadi backend digantikan
stack Supabase lokal di Docker.

## Jalankan

```powershell
powershell -File scripts/local-stack/start-local.ps1
```

Lalu buka http://localhost:5173/ — login admin: `bliaditdev@gmail.com` / `admin123`.

Matikan: `powershell -File scripts/local-stack/stop-local.ps1`

## Port lokal (bukan 54321-54324)

Port default Supabase **tidak bisa dipakai** di laptop ini: Windows me-reserve
rentang 54237-54636 (Hyper-V/WSL), termasuk 54321/54322/54323/54324, jadi
Docker gagal bind dengan error "ports are not available ... access permissions".
Semua port dipindah ke 54921-54924 lewat `supabase/config.toml` (dan
`scripts/local-supabase/supabase/config.toml`):

| Layanan | Port | URL |
| --- | --- | --- |
| API / Kong | 54921 | http://127.0.0.1:54921 |
| Postgres | 54922 | 127.0.0.1:54922 (postgres/postgres) |
| Studio | 54923 | http://127.0.0.1:54923 |
| Mailpit | 54924 | http://127.0.0.1:54924 |
| Analytics | 54927 | http://127.0.0.1:54927 |

Kalau suatu saat rentang reserved Windows berubah, cek ulang dengan
`netsh interface ipv4 show excludedportrange protocol=tcp` lalu sesuaikan
`config.toml` + parameter `$DbPort` di skrip `scripts/local-*`.

## Kenapa ada workdir bayangan (`scripts/local-supabase/`)

`supabase/migrations/` berisi DUA versi schema penuh:

- `20260329121424_...sql` — versi lama
- `20260403193419_...sql` — versi baru (ini yang sesuai dengan DB produksi)

Kalau keduanya dijalankan berurutan, versi lama membuat tabel lebih dulu lalu versi baru
gagal `already exists`, dan karena `supabase start` memakai ON_ERROR_STOP, seluruh
`supabase start` gagal. Bentuk tabel hasil lokal jadi beda dari produksi
(`src/integrations/supabase/types.ts`).

Solusinya: CLI dijalankan dengan `--workdir scripts/local-supabase` (folder tanpa
migrations), lalu migrasi asli diterapkan manual lewat
`scripts/local-db/apply-local-stack-migrations.ps1` dengan urutan:
versi produksi dulu, baru sisanya. Hasilnya dicek terhadap `types.ts` oleh
`scripts/local-stack/tools/compare-schema.mjs` — mismatch kolom: 0.

Skrip apply itu juga memberi grant Supabase-standard (anon/authenticated/service_role),
yang tidak ada secara default di Postgres biasa.

## Login OTP tanpa SMTP

Stack lokal tidak punya server email, jadi `send-login-otp` **tidak** mengirim email:
kalau tidak ada profil SMTP di DB dan `SMTP_USER`/`SMTP_PASS` juga tidak diset, fungsi
hanya menyimpan kode 6 digit di `auth.users.raw_user_meta_data.login_otp` (beserta
`login_otp_expires`).

Di mode dev (`npm run dev`), `AdminLoginPage` membaca kode itu lewat
`supabase.auth.getUser()` lalu **menampilkannya langsung di halaman OTP** (kotak
kuning) dan otomatis mengisi 6 kotak input. Di build produksi blok itu tidak
dirender sama sekali — `import.meta.env.DEV` jadi gate-nya.

Kalau ada profil SMTP aktif (lihat bagian di bawah) atau env edge function punya
`SMTP_USER`/`SMTP_PASS`, email dikirim seperti biasa dan kode tidak lagi ditampilkan
di layar.

Uji alurnya:

```bash
node scripts/local-stack/tools/test-otp.mjs         # headless, tanpa browser
node scripts/local-stack/tools/test-otp-browser.mjs # Chrome headless via CDP
```

Keduanya tidak mencetak nilai kodenya.

## Multi-akun SMTP + failover otomatis

Setiap akun Gmail punya kuota kirim harian, jadi aplikasi bisa memakai lebih dari
satu akun. Kelolanya di **Pengaturan → SMTP Mail** (`/admin/pengaturan`).

| Konsep | Arti |
| --- | --- |
| Profil | Satu akun email pengirim: alamat, app password, host, port, batas kirim |
| Batas kirim | Berapa email yang boleh dikirim per jendela kuota (`daily_limit`) |
| Jendela kuota | Durasi jendela dalam menit (`window_minutes`, default 1440 = 24 jam) |
| Prioritas | Makin kecil, makin dulu dipakai (`priority`) |

Saat email dikirim, `smtp_claim_profile()` mengunci satu slot kuota secara atomik
(`FOR UPDATE SKIP LOCKED`), jadi dua permintaan bersamaan tidak memakai slot yang
sama. Kalau Gmail menolak dengan error kuota (`4.7.28` / `5.7.28`), profil ditandai
`limited`, `cooldown_until` diisi sampai jendela kuota berikutnya, dan sistem
otomatis mencoba profil berikutnya. Error lain (kredensial salah, jaringan) ditandai
`error` dengan cooldown 15 menit.

Jendela kuota yang sudah habis otomatis direset: counter kembali ke 0, status kembali
`active`, dan profil bisa dipakai lagi. UI menampilkan hitung mundur "Kuota terisi
lagi dalam ..." per profil.

App password disimpan di tabel `smtp_credentials` yang hanya bisa diakses
`service_role` — semua operasi lewat edge function `smtp-manage`, jadi password
tidak pernah sampai ke browser.

Seed profil pertama (kredensial lewat env var, tidak masuk repo):

```bash
SMTP_PROFILE_EMAIL=akun@gmail.com \
SMTP_PROFILE_PASSWORD=app-password \
SMTP_PROFILE_LABEL="Gmail Utama" \
node scripts/local-stack/tools/seed-smtp-profile.mjs
```

Uji:

```bash
node scripts/local-stack/tools/verify-smtp.mjs             # logika kuota + failover
node scripts/local-stack/tools/check-smtp-credentials.mjs  # cek app password (tanpa kirim email)
node scripts/local-stack/tools/check-smtp-settings-browser.mjs # cek halaman di Chrome headless
```

## Isi folder

| File | Fungsi |
| --- | --- |
| `start-local.ps1` / `stop-local.ps1` | nyalakan/mematikan seluruh stack |
| `tools/write-local-env.ps1` | tulis `.env.local` (URL + key publik lokal) |
| `tools/seed-local-admin.ps1` | buat akun admin di GoTrue + isi profile/role/branch |
| `tools/seed-local-products.ps1` | isi master/katalog/stok unit contoh (dipanggil otomatis oleh `start-local.ps1`) |
| `tools/seed-local-products.sql` | isi SQL seed produk lokal (idempoten) |
| `tools/patch-local-schema.sql` | tambah kolom yang dipakai frontend tapi belum ada di migrasi |
| `tools/apply-local-seed.mjs` | jalankan patch skema + seed produk lewat `docker exec psql` |
| `tools/apply-sql.mjs` | jalankan sembarang file SQL (mis. migrasi baru) ke DB lokal |
| `tools/seed-local-stock.mjs` | seed stok aksesoris + sparepart servis dari file Excel |
| `tools/check-master-products-browser.mjs` | cek isi halaman Master Produk di Chrome headless |
| `tools/verify-local.mjs` | smoke test: login, RLS, query, edge function |
| `tools/compare-schema.mjs` | bandingkan schema DB lokal vs `types.ts` |
| `tools/test-otp.mjs` | uji alur OTP lewat HTTP (baca OTP dari metadata) |
| `tools/test-otp-browser.mjs` | uji alur OTP di Chrome headless sampai masuk dashboard |
| `tools/seed-smtp-profile.mjs` | buat/update satu profil SMTP (kredensial dari env var) |
| `tools/verify-smtp.mjs` | uji logika kuota + failover tanpa kirim email |
| `tools/check-smtp-credentials.mjs` | cek app password profil SMTP (AUTH saja, tanpa kirim email) |
| `tools/check-smtp-settings-browser.mjs` | cek halaman Pengaturan > SMTP Mail di Chrome headless |
| `../local-supabase/` | workdir bayangan untuk `supabase start` (junction ke `supabase/functions`) |

## Seed produk lokal

`supabase/seed.sql` resmi **tidak berisi produk** — katalog lama hanya pernah ada
di DB Supabase Cloud yang sekarang sudah tidak ada (`*.supabase.co` NXDOMAIN).
Akibatnya `/admin/master-produk` dan `/admin/katalog` kosong di stack lokal.

`tools/seed-local-products.sql` mengisinya: 20 seri iPhone + iPad/MacBook/Watch/
AirPods, tiap seri punya varian storage × warna × jenis garansi
(Resmi Bea Cukai, Resmi Indonesia iBox/Digimap/Blibli),
serta entri katalog dan unit stok (IMEI/serial) supaya kolom "Unit" dan
"Katalog" terisi.

Id produk dihitung dari `md5(kunci)` sehingga file ini **idempoten** — aman
dijalankan berulang tanpa menghasilkan duplikat. Jalankan manual:

```powershell
pwsh -File scripts/local-stack/tools/seed-local-products.ps1
```

Seed ini juga merapikan 3 aksesori yang terduplikasi: dua migrasi berbeda
men-seed aksesori yang sama (`20260405022117` tanpa constraint unik, lalu
`20260405200000` dengan uuid tetap), sehingga tiap aksesori muncul 2× di
Master Produk dan tiap bonus item muncul 2×. Yang dipertahankan satu baris
per nama, dan relasi `bonus_items` diarahkan ke master produk yang dipertahankan.

## Stok display vs gudang (aksesoris)

Stok aksesoris dipecah dua bucket di `accessory_stock_ledger.stock_area`:

- `gudang` — barang baru masuk, belum ditarik ke etalase
- `display` — barang yang sudah ada di etalase toko

Penjualan (POS / bonus) selalu mengurangi `display` dulu, sisanya dari `gudang`.
Barang baru masuk menambah `gudang`; `display` bertambah dengan menarik dari
`gudang`. Semua mutasi lewat RPC database (`add_accessory_stock`,
`move_accessory_to_display`, `deduct_accessory_stock`, `restore_accessory_stock`)
supaya kedua bucket tidak pernah selisih dan aman dari race antar kasir.

Membatalkan transaksi mengembalikan stok ke bucket asal lewat
`restore_accessory_stock` (bukan insert `+1` manual), jadi display/gudang
kembali persis seperti sebelum penjualan.

## Seed stok dari Excel (aksesoris + sparepart)

`tools/seed-local-stock.mjs` membaca file Excel
`Database stok utama-3.xlsx` (sheet `Aksesoris` dan `ServiceSparepart`).

Sheet `Aksesoris` punya kolom Merk | Nama Produk | Stok Display | Stok Gudang |
Stok Total | tgl update stok | Harga Jual. Seeder menulis:

- satu master produk per aksesoris (series = `Merk Nama Produk`, harga = Harga Jual)
- stok awal: satu baris `purchase` ke `gudang` (qty = Stok Total) plus satu
  `display_restock` (gudang −Display, display +Display), sehingga posisi akhir
  persis Display/Gudang di spreadsheet

Sheet `ServiceSparepart` masuk ke tabel terpisah `public.service_spareparts`
(bukan master produk), di halaman `/admin/sparepart-servis`.

File Excel dibaca dari `scripts/local-stack/data/Database stok utama-3.xlsx`;
kalau belum ada di sana, seeder fallback ke folder Downloads. Lihat dulu isi
hasil baca tanpa menulis ke DB:

```bash
node scripts/local-stack/tools/seed-local-stock.mjs --dump
```

Lalu jalankan:

```bash
node scripts/local-stack/tools/seed-local-stock.mjs
```

Seeder ini idempoten (baris seed ditandai `notes = '[seed excel]'`, dan
`service_spareparts` di-upsert lewat conflict key `jenis + series + grade`).

## Patch skema lokal

Ada kolom yang dipakai frontend tapi tidak ada di file migrasi repo. Asalnya:
perubahan itu pernah dijalankan manual lewat Supabase SQL Editor (pola yang
sama seperti `docs/ops/database/migration-guide.md`), jadi tidak pernah
masuk folder `supabase/migrations/`.

`tools/patch-local-schema.sql` menambahkannya di DB lokal:

- `warranty_labels.sort_order` + `description` — tanpa ini, query label di
  Master Produk error, halaman jatuh ke label statis, dan modal "Kelola Tipe"
  kosong. Patch ini juga mengisi `sort_order` supaya urutan label sama dengan
  form tambah produk (Bea Cukai → iBox → Inter → Whitelist → Digimap → Resmi Apple).
- `catalog_products.*` (`publish_to_pos`, `publish_to_marketplace`,
  `short_description`, `gallery_urls`, `spec_*`, `discount_*`, `branch_id`, …) —
  dipakai `KatalogPage` & `KatalogFormPage`. Tanpa ini select katalog error
  dan daftar katalog kosong.

Semua `ADD COLUMN IF NOT EXISTS`, jadi aman dijalankan berulang. Dijalankan
otomatis oleh `apply-local-seed.mjs` sebelum seed produk. `types.ts` juga
diselaraskan supaya tipe frontend cocok.

Catatan: `src/integrations/supabase/types.ts` dibuat sebelum kolom-kolom ini
ada, jadi `compare-schema.mjs` masih cocok (tool itu hanya mencari kolom yang
hilang, bukan kolom ekstra).


## Catatan

- `VITE_UPLOAD_URL` masih menunjuk ke API upload produksi (`ivaloragadget.com`), jadi
  unggah gambar masih lewat server VPS, bukan lokal.
- Tabel `public.doku_payment_channels` tidak terbentuk (dependensi migrasi yang bentrok),
  jadi fitur kanal pembayaran DOKU tidak jalan lokal.
- Reset DB: `scripts/local-db/apply-local-stack-migrations.ps1` lalu
  `scripts/local-stack/tools/seed-local-admin.ps1` lalu
  `scripts/local-stack/tools/seed-local-products.ps1`.
