# [MUST-READ] Panduan Seed Database dari Portodit Production

## Konteks

Data asli ada di Supabase production milik portodit:
- **Project ID**: `mreqldvlkkedcgyxcaon`
- **URL**: `https://mreqldvlkkedcgyxcaon.supabase.co`

File seed sudah tersedia di repo ini: **`supabase/seed.sql`**

---

## Cara Import ke Supabase Replit

### Opsi A — Via Supabase SQL Editor (Paling Mudah)

1. Buka Supabase dashboard project Replit kamu
2. Pergi ke **SQL Editor** → **New Query**
3. Copy seluruh isi file `supabase/seed.sql` dari repo ini
4. Klik **Run**
5. Buat auth users manual (instruksi ada di bagian bawah seed.sql)

### Opsi B — Via Supabase CLI

```bash
supabase db reset  # ← ini juga jalankan seed.sql otomatis
```

atau hanya seed:

```bash
psql "$DATABASE_URL" < supabase/seed.sql
```

---

## Data yang Diseed

| Tabel | Data |
|-------|------|
| `branches` | 1 cabang: Eastern Park (Surabaya) |
| `user_profiles` | 2 user: Admin + Karyawan |
| `user_roles` | super_admin + employee |
| `user_branches` | Assignment ke Eastern Park |

---

## Akun Login Setelah Seed

| Role | Email | Password |
|------|-------|----------|
| Super Admin | bliaditdev@gmail.com | admin123 |
| Karyawan | portodit@gmail.com | 123456 |

---

## Link Export Langsung (REST API)

Kalau Replit butuh data segar dari production portodit, bisa panggil:

```
GET https://mreqldvlkkedcgyxcaon.supabase.co/rest/v1/branches?select=*
Headers:
  apikey: <SUPABASE_SERVICE_ROLE_KEY atau ANON_KEY>
  Authorization: Bearer <KEY>
```

Tabel yang tersedia via REST:
- `/rest/v1/branches`
- `/rest/v1/user_profiles`
- `/rest/v1/user_roles`
- `/rest/v1/user_branches`

> ⚠️ Akses REST membutuhkan API key. Untuk data produksi, gunakan file `supabase/seed.sql` yang sudah di-commit di repo ini — lebih aman dan tidak perlu key.

---

## Auto-Sync (Jangka Panjang)

Setiap kali ada perubahan data penting di production, Replit akan:
1. Export ulang via script dan update `supabase/seed.sql`
2. Commit ke repo dengan pesan `chore: update seed.sql`
3. Replit bisa langsung re-run file tersebut
