# TASK: Transaksi Detail — Cara Bayar Accordion, Polish UI, Hide Countdown Lunas

**Tanggal:** 2026-04-08
**Scope:** `src/pages/admin/transaksi/TransaksiDetailPage.tsx`
**Commit:** `4e08e26`

---

## Perubahan yang Dilakukan

### 1. DOKU_GUIDES — Restructure ke Multi-Method Accordion

Type baru:
```ts
type DokuMethod = { name: string; steps: string[] };
type DokuBankGuide = { label: string; methods: DokuMethod[] };
```

Setiap bank kini punya beberapa metode bayar (sesuai tampilan di halaman DOKU):
- **BCA**: BCA ATM, m-BCA (BCA Mobile), BCA Internet Banking (KlikBCA)
- **BNI**: ATM BNI, BNI Mobile Banking, BNI Internet Banking
- **BRI**: ATM BRI, BRImo, BRI Internet Banking
- **Mandiri**: ATM Mandiri, Livin' by Mandiri
- **BSI**: ATM BSI, BSI Mobile
- **Permata**: ATM Permata, PermataMobile X
- **CIMB**: ATM CIMB, OCTO Mobile, OCTO Clicks
- **Default**: ATM, Mobile Banking

### 2. Komponen HowToPaySection

Ganti rendering cara bayar lama (flat ol) dengan komponen accordion baru `HowToPaySection`:
- Setiap method = accordion item yang bisa di-expand/collapse
- State lokal `open: number | null` — hanya satu method bisa terbuka
- Footer note: **"Kirim bukti pembayaran ke sales setelah selesai melakukan transfer."** (bold)

Penggunaan:
```tsx
<HowToPaySection guide={getDokuGuide(transaction.payment_method_name ?? "")} />
```

### 3. `isCompleted` Cover Status "paid"

Sebelumnya `isCompleted = status === "completed"`. Status "paid" (DOKU callback sukses, belum dikonfirmasi admin) tidak masuk isCompleted, sehingga countdown tetap muncul.

Fix:
```ts
const isPaid      = transaction?.status === "paid";
const isCompleted = transaction?.status === "completed" || isPaid;
```

Efek: saat status "paid", section countdown + tombol Cek Status + Kirim WA otomatis tersembunyi.

### 4. Tanggal — Semibold + 2 Baris

**Sebelum:**
```tsx
<span className="text-sm text-muted-foreground">{formatDateTime(transaction.created_at)}</span>
```

**Sesudah:**
```tsx
<span className="text-sm font-semibold text-muted-foreground">
  Dibuat: {formatDateTime(transaction.created_at)}
</span>
{transaction.confirmed_at && (
  <>
    <span className="text-muted-foreground">·</span>
    <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
      Lunas: {formatDateTime(transaction.confirmed_at)}
    </span>
  </>
)}
```

### 5. VA Number — Double-Click to Copy

Kotak VA number kini:
- `onDoubleClick` → `navigator.clipboard.writeText(va_number)` + toast "Nomor VA disalin!"
- `title="Klik 2× untuk menyalin nomor VA"` (tooltip native)
- Hint text: "Klik 2× atau tekan salin untuk menyalin nomor VA"

### 6. Status Auto-Refresh Indicator — Bigger, Bold, Orange

**Sebelum:** `text-[10px] text-muted-foreground/70`

**Sesudah:** `text-xs font-bold text-orange-500 dark:text-orange-400`

---

## Catatan untuk Replit

Perubahan ini **frontend-only**. Tidak ada perubahan schema DB, RLS, atau Edge Functions.
