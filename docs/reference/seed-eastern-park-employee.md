# [INFO] Seed Data: Eastern Park Branch + Employee Account

> ⚠️ NOTE: Supabase ini MILIK PORTODIT SENDIRI (bukan Supabase Replit).
> User bisa langsung buat data ini sendiri di Supabase dashboard.
> File ini hanya referensi SQL jika dibutuhkan.

---

## Data yang Perlu Dibuat

### 1. Cabang Eastern Park
Cek apakah sudah ada di tabel `branches` dengan nama "Eastern Park".
Jika belum ada, jalankan di SQL Editor Supabase:
```sql
INSERT INTO branches (name, address, is_active)
VALUES ('Eastern Park', 'Eastern Park, Surabaya', true)
ON CONFLICT DO NOTHING;
```

### 2. Akun Employee (portodit@gmail.com)
Cara paling mudah:
1. Buka → https://supabase.com/dashboard/project/zmupdnkvtfvamlskdagb/auth/users
2. Klik **"Add User"** → masukkan:
   - **Email:** portodit@gmail.com
   - **Password:** 123456
3. Salin UUID user yang baru dibuat
4. Jalankan SQL berikut di SQL Editor (ganti `USER_UUID` dengan UUID tadi):

```sql
INSERT INTO user_profiles (id, full_name, role, branch_id, is_active)
SELECT 
  'USER_UUID'::uuid,
  'Karyawan Eastern Park',
  'employee',
  b.id,
  true
FROM branches b
WHERE b.name = 'Eastern Park'
ON CONFLICT (id) DO UPDATE SET
  full_name = 'Karyawan Eastern Park',
  role = 'employee',
  branch_id = EXCLUDED.branch_id,
  is_active = true;
```

## Catatan
- Jika nama tabel bukan `user_profiles`, sesuaikan dengan schema yang ada (bisa `profiles` atau `admin_profiles`)
- User ini untuk testing fitur Stok Opname sebagai karyawan cabang Eastern Park
