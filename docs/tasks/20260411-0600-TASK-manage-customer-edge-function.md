# TASK: Edge Function manage-customer — Backend Manajemen Customer

**Tanggal:** 2026-04-11
**Platform:** Replit → Supabase Edge Function
**Status:** ✅ Selesai (deployed)

---

## Latar Belakang

Frontend halaman `/admin/manajemen-customer` sudah ada lengkap (`ManajemenCustomerPage.tsx`), tapi backend Edge Function `manage-customer` belum dibuat. Halaman ini membutuhkan:
- List customer (gabungan registered users + guest dari POS)
- 2 tipe customer: **Dengan Akun** (terdaftar di auth) dan **Tanpa Akun** (guest dari transaksi POS)
- CRUD: create, verify email, update email/password, suspend, activate, delete
- Detail: alamat + riwayat transaksi

## Arsitektur

### Data Sources
- `auth.users` → registered customers (diakses via Admin Auth API)
- `user_profiles` → nama, phone, status
- `user_roles` → untuk filter admin/employee (EXCLUDE dari daftar customer)
- `transactions` → guest customer data (customer_name/email/phone tanpa customer_user_id)
- `customer_addresses` → alamat tersimpan

### Customer Tanpa Akun (Guest)
- Dikumpulkan dari `transactions` where `customer_user_id IS NULL`
- Deduplikasi berdasarkan email atau phone
- ID format: `pos_guest_N`
- Jika email guest cocok dengan registered user → digabungkan ke akun terdaftar

### Filter Admin
- Query `user_roles` → semua user dengan role (super_admin, admin_branch, employee, etc.) di-exclude
- Hanya user TANPA entry di `user_roles` yang dianggap customer

## Actions yang Didukung

| Action | Deskripsi |
|--------|-----------|
| `list_customers` | List semua customer + tx stats, filter by branch |
| `search_customers` | Search by keyword (nama/email/phone) |
| `get_customer_detail` | Alamat + riwayat transaksi customer |
| `create_customer` | Buat akun baru (auto verify email) |
| `verify_email` | Verifikasi email manual |
| `update_email` | Ubah email + sync ke user_profiles |
| `update_password` | Ganti password |
| `suspend` | Ban user + set status suspended |
| `activate` | Unban user + set status active |
| `delete` | Hapus permanen (addresses + profile + auth) |
| `export_customers` | Alias dari list_customers |

## Deploy Command
```bash
SUPABASE_ACCESS_TOKEN=$(printenv SUPABASE_ACCESS_TOKEN) npx supabase@latest functions deploy manage-customer --project-ref mreqldvlkkedcgyxcaon --no-verify-jwt
```

## File yang Dibuat
- `supabase/functions/manage-customer/index.ts`
