# Panduan Kolaborasi Replit
### Project: Ivalora Gadget
### Repo: `https://github.com/portodit/IVALORA-GADGET` ← SELALU INI, TIDAK PERNAH BERUBAH
### Supabase: `zmupdnkvtfvamlskdagb` ← MILIK PORTODIT SENDIRI, bukan Replit

---

## STATUS REPLIT AGENT

> ✅ **SIAP MENERIMA TASK**
> Setiap task yang diberikan akan dikerjakan sesuai aturan di panduan ini.
> Progress penyelesaian akan disampaikan secara jelas di setiap langkah.

---

## 1. Setup Awal — Integrasi GitHub ke Replit

Agar Replit bisa push ke repo yang sama dengan Replit:

### Buat GitHub Personal Access Token (Classic)

1. Buka → **https://github.com/settings/tokens/new**
2. **Note**: isi `replit-ivalora`
3. **Expiration**: `No expiration`
4. **Select scopes**: centang **`repo`** ✅ (paling atas)
5. Klik **"Generate token"** → copy token (format: `ghp_xxxxxxxxxx`)

### Simpan Token di Replit Secrets

1. Di Replit → tab **Secrets**
2. Buat: `GITHUB_PERSONAL_ACCESS_TOKEN` → paste token
3. Simpan

---

## 2. Filosofi Kolaborasi — Replit sebagai Lab, Replit sebagai Produksi

> Ini adalah aturan utama yang menentukan bagaimana semua pekerjaan dibagi.

```
Replit = Laboratorium (eksplorasi, eksperimen, development fitur)
Replit = Produksi (menerapkan perubahan DB yang sudah terdokumentasi)
```

### Alur Besar:

```
User kasih task ke Replit
        ↓
Replit kerjakan fitur / perubahan
        ↓
Jika ada perubahan DB (RLS/schema/edge fn):
  → Replit dokumentasikan sebagai SQL/brief
  → Push ke docs/briefs/ dengan tag [MUST-READ]
  → User paste ke Replit → Replit apply ke production DB
        ↓
Jika hanya perubahan frontend/logika:
  → Replit push langsung ke src/
  → Selesai
```

### Mengapa model ini efisien:
- Replit bisa bergerak cepat tanpa menunggu Replit
- Replit hanya perlu **apply** — tidak perlu mikir atau desain ulang
- Semua perubahan DB terdokumentasi dengan jelas di Git
- Rollback mudah — semua tersimpan di history

---

## 3. Aturan Wajib Sebelum Menjalankan Setiap Task

> ⚠️ **WAJIB dijalankan sebelum task apapun:**

```bash
git pull origin main
```

Tujuannya: memastikan kode Replit up-to-date dengan perubahan terbaru dari Replit sebelum mulai mengerjakan apapun.

---

## 4. Aturan Task — RLS / Edge Functions / Query Data / Schema

Setiap task dari user yang menyangkut:
- **RLS Policies**
- **Edge Functions**
- **Query data / Schema database**
- **Migration tabel**

agent **WAJIB** membuat file brief baru di folder `docs/briefs/` dengan format nama:

```
rls-[tabel]-[deskripsi].md
edge-fn-[nama-function]-[deskripsi].md
schema-[tabel]-[deskripsi].md
```

### Isi File Brief Wajib Mencakup:

```md
## [MUST-READ] — Judul Task

**Tipe:** RLS Policy / Edge Function / Schema Migration
**Tabel/Function:** nama_tabel atau nama_function
**Prioritas:** Tinggi / Sedang / Rendah

### Yang Perlu Dilakukan Replit:
(Jelaskan spesifik — Replit tinggal apply, tidak perlu desain dari nol)

### SQL / Detail Teknis:
(SQL migration siap pakai)

### Verifikasi:
(Query SQL untuk mengecek hasilnya)
```

### Yang Dilakukan Replit:
- **RLS** → jalankan SQL migration policy
- **Edge Function** → update dan re-deploy function
- **Schema** → jalankan migration, update RLS kalau perlu

**Replit tidak perlu buat dari nol** — cukup apply perubahan yang tertulis di file.

---

## 5. Aturan Commit — File yang BOLEH dan TIDAK BOLEH Di-push

### ✅ BOLEH di-commit ke GitHub:
- `src/` — semua perubahan kode frontend
- `public/` — aset statis
- `supabase/` — config dan seed SQL
- `docs/briefs/` — brief fitur
- `docs/guides/` — panduan kerja
- `docs/reference/` — dokumen acuan
- `docs/tasks/` — log task harian
- `docs/qa/` — brief dan hasil pengujian
- `index.html` — hanya jika ada perubahan konten

### ❌ TIDAK BOLEH di-commit ke GitHub (menyebabkan build error di Replit):

| File/Folder | Alasan |
|---|---|
| `vite.config.ts` | Format Replit tidak kompatibel dengan Replit |
| `package.json` | Replit pakai `catalog:` references yang tidak dikenal Replit |
| `artifacts/` | Struktur internal monorepo Replit |
| `lib/` | Library internal Replit |
| `.replit` | Config khusus Replit |
| `replit.md` | Dokumentasi internal Replit |
| `pnpm-workspace.yaml` | Config workspace Replit |
| `node_modules/` | Jangan pernah |

### Cara Push yang Aman:
Selalu push melalui **clone repo terpisah di `/tmp/ivalora-gadget/`**. Gunakan `git add` secara eksplisit per file/folder — jangan `git add -A` atau `git add .`.

---

## 6. Aturan Setelah Menyelesaikan Task

Setelah selesai mengerjakan setiap task:

1. ✅ Verifikasi app masih berjalan (cek log, screenshot)
2. ✅ Push hanya file yang relevan (sesuai aturan di atas)
3. ✅ Tulis commit message yang deskriptif
4. ✅ Laporkan progress ke user dengan jelas:
   - Apa yang sudah selesai
   - Apakah ada file `[MUST-READ]` yang perlu di-paste ke Replit
   - Apakah ada langkah selanjutnya

### Format Commit Message:
- ✅ `feat: tambah halaman laporan penjualan per cabang`
- ✅ `seed: update master_products aksesoris baru`
- ✅ `docs: [MUST-READ] RLS policy baru tabel orders`
- ❌ `update files`

---

## 7. Alur Kerja Lengkap Per Task

```
Terima task dari user
        ↓
1. git pull origin main  ← WAJIB PERTAMA
        ↓
2. Analisis: apakah task menyangkut DB (RLS/Schema/Edge Fn)?
        ↓
   YA  → Kerjakan / dokumentasikan
          → Buat file [MUST-READ]-xxx.md di docs/briefs/
          → Push ke GitHub
          → Lapor ke user: "Ini file yang perlu di-paste ke Replit: ..."
          → Replit apply (migration/deploy)
        ↓
   TIDAK → Kerjakan di kode (src/, public/, dll)
            → Verifikasi app masih jalan
            → Push file yang berubah
            → Lapor selesai ke user
```

---

## 8. Ringkasan Pembagian Tugas

| Task | Platform | Output di GitHub |
|---|---|---|
| Fitur UI / halaman baru | Replit | Push `src/` |
| Perbaikan bug frontend | Replit | Push `src/` |
| Seed / isi data database | Replit | Direct insert via API + update `supabase/seed.sql` |
| RLS Policies | Replit (via brief) | Push `.md` di `docs/briefs/` |
| Edge Functions | Replit (via brief) | Push `.md` di `docs/briefs/` |
| Schema / migration tabel | Replit (via brief) | Push `.md` di `docs/briefs/` |
| Query tanpa batas RLS | Replit (Edge Function) | Push `.md` di `docs/briefs/` |

---

## 9. Informasi Project

- **GitHub Repo:** https://github.com/portodit/ivalora-gadget
- **Supabase URL:** `https://zmupdnkvtfvamlskdagb.supabase.co`
- **Supabase Dashboard:** https://supabase.com/dashboard/project/zmupdnkvtfvamlskdagb
- **Anon Key:** tersimpan di Replit Secrets → `VITE_SUPABASE_PUBLISHABLE_KEY`
- **Service Role Key:** hanya di Replit secara internal — Replit pakai anon + admin login
- **Admin Login:** `bliaditdev@gmail.com` / `admin123` (untuk operasi via REST API)
