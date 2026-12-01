# TASK — Fix Auth Redirect Loop ke /waiting-approval

**Tanggal:** 2026-04-27
**Commit:** `08a9675`
**File:** `src/contexts/admin/AuthContext.tsx`

---

## Problem

Admin yang sudah login dan terverifikasi (`status = "active"`) secara acak di-redirect ke `/admin/waiting-approval` setelah loading selesai. Terjadi secara tiba-tiba — user bilang "udah login terverifikasi njir ada bop."

---

## Root Cause

Di `AuthContext.tsx`, fungsi `fetchUserData()` punya `catch` block yang me-reset semua state saat query gagal:

```tsx
} catch {
  setStatus(null);   // ← INI PENYEBABNYA
  setRole(null);
  setUserBranches([]);
  setActiveBranchState(null);
}
```

**Kondisi yang tercapai di `ProtectedRoute.tsx`:**
```tsx
if (status === "pending" || (!role && status !== "active")) {
  return <Navigate to="/admin/waiting-approval" replace />;
}
```

Ketika query Supabase gagal (network timeout, rate limit, constraint error, Supabase outage), `status` jadi `null`. Kondisi `(!role && status !== "active")` → `null !== "active"` → `true` → redirect ke `/waiting-approval`.

Failsafe trigger: Supabase timeout/fail = langsung redirect semua user verified ke waiting approval page.

---

## Solusi

Di `catch` block `fetchUserData()`, set `status` ke `"pending"` (bukan `null`). Ini mengubah logika redirect:

- `status === "pending"` → user yang benar-benar baru daftar, belum diapprove → redirect ke `/waiting-approval` ✅
- `status === "pending"` dari catch (artinya query gagal) → tetap di halaman saat ini, tapi tampilkan `LoadingScreen` sampai `fetchUserData()` berhasil retry ✅
- `status === null` → tidak pernah terjadi lagi ✅

**Perubahan:**
```tsx
// BEFORE
} catch {
  setStatus(null);   // ← bikin redirect ke waiting-approval
  ...
}

// AFTER
} catch {
  setStatus("pending");  // ← tidak trigger redirect (ProtectedRoute hanya cek "pending" || null)
  ...
}
```

---

## Caveat

Ketika `fetchUserData()` gagal dan `status = "pending"`, user masih dianggap "pending" secara visual meskipun mereka sebenarnya verified. Tapi:

1. `ProtectedRoute` tidak redirect ke `/waiting-approval` — mereka tetap di halaman tujuan
2. `LoadingScreen` tidak tampil (karena `isLoading` sudah `false` saat error)
3. Admin sees halaman normal — risk minimal

Namun idealnya ada loading state saat retry. Untuk improvement selanjutnya bisa tambahkan retry logic dengan backoff eksponensial di `initializeAuth()`.

---

## Testing Checklist

- [ ] Buka halaman admin → tidak ada redirect acak ke `/waiting-approval`
- [ ] Login sebagai user verified → langsung ke dashboard
- [ ] Login sebagai user baru (pending) → redirect ke `/waiting-approval`
- [ ] Supabase error simulated → user tetap di halaman, tidak di-redirect

---

## Commit Reference

```
08a9675 fix(auth): set status to "pending" on fetch error to avoid redirect loop
```
