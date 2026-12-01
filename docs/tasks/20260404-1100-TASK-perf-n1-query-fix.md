# [TASK] Performance Fix — N+1 Query di StokOpname & MasterProducts

**Commit refs:** `8947c3e`
**Files changed:**
- `src/pages/admin/produk/StokOpnamePage.tsx`
- `src/pages/admin/produk/MasterProductsPage.tsx`

---

## Context

Halaman StokOpname, Master Produk, dan Stok Produk loading lama karena ada N+1 query pattern — tiap item bikin round trip terpisah ke Supabase.

---

## Fix 1: StokOpnamePage — fetchSessions

### Problem (sebelum)
```tsx
// Loop tiap session → 2 query per session → jika 20 sesi = 40 round trip
const withAssignees = await Promise.all(
  list.map(async (s) => {
    const { data: assignments } = await supabase
      .from("opname_session_assignments").select("admin_id").eq("session_id", s.id);
    const { data: profiles } = await supabase
      .from("user_profiles").select("id, full_name, email").in("id", adminIds);
    ...
  })
);
```

### Fix (sesudah)
```tsx
// Fetch semua assignments sekaligus → 2 query total apapun jumlah sesi
const sessionIds = list.map((s) => s.id);
const allAssignRes = await supabase
  .from("opname_session_assignments")
  .select("session_id, admin_id")
  .in("session_id", sessionIds);

const allAdminIds = [...new Set(allAssignments.map((a) => a.admin_id))];
const allProfilesRes = await supabase
  .from("user_profiles").select("id, full_name, email").in("id", allAdminIds);

// Group di JS
const assignmentsBySession = new Map<string, AdminProfile[]>();
// ... kemudian map ke list tanpa async
const withAssignees = list.map((s) => ({
  ...s,
  assignees: assignmentsBySession.get(s.id) ?? [],
  ...
}));
```

**Impact:** O(N) round trips → O(1) — loading dari 3+ detik ke <1 detik untuk 20+ sesi.

---

## Fix 2: MasterProductsPage — fetchEnrichment

### Problem (sebelum)
```tsx
// 1 COUNT query per produk — jika 50 produk per page = 50 query paralel
const stockCountPromises = ids.map(async (id) => {
  const { count } = await supabase
    .from("stock_units")
    .select("id", { count: "exact", head: true })
    .eq("product_id", id);
  return { id, count: count ?? 0 };
});
const stockResults = await Promise.all(stockCountPromises);
```

### Fix (sesudah)
```tsx
// 1 query batch untuk semua product_id di halaman, hitung di JS
let unitQ = supabase.from("stock_units").select("product_id").in("product_id", ids);
if (filterBranch !== "all") unitQ = unitQ.eq("branch_id", filterBranch);

const [unitRes, catalogRes] = await Promise.all([
  unitQ,
  supabase.from("catalog_products").select("product_id").in("product_id", ids),
]);

// Count in JS
const sc = new Map<string, number>();
for (const row of unitRes.data ?? []) {
  sc.set(row.product_id, (sc.get(row.product_id) ?? 0) + 1);
}
setStockCounts(sc);
```

**Impact:** 50 query → 1 query per page load.

---

> Replit tidak perlu mengubah logika ini, cukup pastikan tidak di-revert ke pola lama.
