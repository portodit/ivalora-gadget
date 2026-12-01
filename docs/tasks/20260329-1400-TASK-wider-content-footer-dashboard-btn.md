## Task: Lebar Konten Desktop + Footer Global + Fix Tombol Ke Dashboard

**Tanggal**: 2026-03-29 14:00
**Files**:
- `src/components/layout/DashboardLayout.tsx`
- `src/pages/NotFound.tsx`

---

### 1. DashboardLayout.tsx — Lebar Konten + Footer

#### Padding Main Content Diperlebar
Sebelum: `p-4 md:p-6` (sama di semua breakpoint)
Sesudah: `p-4 sm:p-5 md:p-6 lg:px-10 lg:py-7`

Efek di desktop (≥1024px): padding horizontal jadi 40px (px-10) sehingga konten lebih "bernapas" dan tidak terlalu rapat ke sidebar.
Mobile & iPad tetap responsive seperti semula.

#### Footer Baru di Bawah Setiap Halaman Admin
Ditambahkan footer global di dalam `<main>` DashboardLayout:
```
border-t border-border/60
© 2026 · IVALORA RETAIL MANAGEMENT SYSTEM · Created with love by IVALORA IT DEVELOPMENT
font-medium text-[11px] text-muted-foreground/50 text-center
```
Footer ini muncul di **semua halaman admin** (dashboard, stok, master produk, katalog, dll.) karena DashboardLayout membungkus semua route admin.

#### Struktur HTML Baru
```
<div class="min-h-screen bg-background flex flex-col">
  <AppSidebar />
  <TopNavbar />
  <main class="md:ml-[72px] pt-16 flex-1 flex flex-col">
    <div class="flex-1 p-4 sm:p-5 md:p-6 lg:px-10 lg:py-7">
      {children}
    </div>
    <footer class="border-t border-border/60 mt-8">
      <p>© 2026 · IVALORA RETAIL MANAGEMENT SYSTEM · Created with love by IVALORA IT DEVELOPMENT</p>
    </footer>
  </main>
</div>
```

---

### 2. NotFound.tsx — Tombol "Ke Dashboard" + Footer

#### Fix Tombol Ke Dashboard — Role-aware Navigation
Sebelum: selalu `navigate("/admin")` untuk semua pengguna

Sesudah menggunakan `useAuth()`:
```ts
const { role } = useAuth();
const dashboardPath = role && role !== null ? "/admin/dashboard" : "/";
```
- Admin (super_admin, admin_branch, employee, web_admin) → `/admin/dashboard`
- Customer / tidak login (role = null) → `/` (halaman utama/landing)

#### Footer 404 Page — Diperbarui
Sebelum: `<p class="absolute bottom-5 text-xs ...">© 2026 IVALORA RMS</p>`

Sesudah:
```html
<div class="absolute bottom-0 left-0 right-0 border-t border-border/40 py-3 px-6">
  <p class="text-[11px] text-muted-foreground/40 tracking-wide text-center">
    © 2026 · IVALORA RETAIL MANAGEMENT SYSTEM · Created with love by IVALORA IT DEVELOPMENT
  </p>
</div>
```
Perubahan:
- Posisi: `bottom-5` → `bottom-0` full width dengan `border-t` abu di atas
- Font: lebih kecil `text-xs` → `text-[11px]`, konsisten dengan footer global
- Teks: lebih panjang dan deskriptif
- Ditambah `pb-24` ke container utama agar konten tidak tertimpa footer
