# TASK: TransaksiDetailPage — DOKU Payment Section Refactor

**Tanggal:** 2026-04-06
**Commit:** `5ea3c3ea`
**Dikerjakan oleh:** Replit Agent

---

## Ringkasan

Halaman Detail Transaksi (admin) untuk transaksi DOKU diperbaiki UI-nya:
1. **PaymentChannelLogo** menampilkan nama lengkap tanpa truncation dan tanpa strip "DOKU –" prefix
2. **Info card pembayaran** baru (referensi, nominal, expiry, link)
3. **Tombol "Cek Status Pembayaran"** menggantikan "Bayar via DOKU" sebagai primary action
4. **Indikator auto-refresh** setiap 10 detik (auto-poll sudah ada sebelumnya)

---

## File yang Diubah

| File | Status | Keterangan |
|---|---|---|
| `src/pages/admin/transaksi/TransaksiDetailPage.tsx` | Modified | Semua perubahan di bawah |

---

## Perubahan Detail

### 1. PaymentChannelLogo — Nama Penuh Tanpa Truncation

**Sebelum:**
```tsx
const label = pmName.replace(/^doku\s*[-–—]\s*/i, "").trim() || "DOKU";
// ... truncate max-w-[160px] / truncate max-w-[180px]
<span className="text-base font-bold text-foreground truncate max-w-[160px]">{label}</span>
```

**Sesudah:**
```tsx
const label = pmName || "DOKU";
const isVA = /virtual.account|VIRTUAL_ACCOUNT|bank/i.test(pmName);
const subLabel = isVA ? "Virtual Account" : /emoney|ovo|dana|shopee|linkaja/i.test(pmName) ? "E-Wallet" : null;
// ... tidak ada truncate, tidak ada max-w
<span>
  <p className="text-base font-bold text-foreground">{label}</p>
  {subLabel && <p className="text-xs text-muted-foreground mt-0.5">{subLabel}</p>}
</span>
```

Efek: "DOKU – Bank Sinarmas" tampil penuh + sub-label "Virtual Account" di bawahnya.

### 2. State Baru

```ts
const [checkingDokuStatus, setCheckingDokuStatus] = useState(false);
const [lastDokuCheck, setLastDokuCheck] = useState<Date | null>(null);
```

### 3. Handler Baru: handleCheckDokuStatus

```ts
const handleCheckDokuStatus = async () => {
  setCheckingDokuStatus(true);
  try {
    await fetchTransaction();
    setLastDokuCheck(new Date());
  } catch {
    toast({ title: "Gagal memperbarui status", variant: "destructive" });
  } finally {
    setCheckingDokuStatus(false);
  }
};
```

### 4. Payment Info Card (Baru, muncul saat transaksi belum terminal)

```tsx
<div className="rounded-xl bg-muted/40 border border-border p-4 space-y-2.5">
  {/* Nomor Referensi */}
  <div className="flex items-center justify-between">
    <span className="text-xs text-muted-foreground">Nomor Referensi</span>
    <span className="text-xs font-bold text-foreground tabular-nums flex items-center gap-1">
      {transaction.transaction_code ?? id?.slice(0, 8).toUpperCase()}
      <CopyButton text={transaction.transaction_code ?? id ?? ""} />
    </span>
  </div>

  {/* Total */}
  <div className="flex items-center justify-between">
    <span className="text-xs text-muted-foreground">Total yang harus dibayar</span>
    <span className="text-sm font-bold text-foreground tabular-nums">{formatCurrency(transaction.total)}</span>
  </div>

  {/* Berlaku hingga (jika ada) */}
  {transaction.doku_expired_date && (
    <div className="flex items-center justify-between">
      <span className="text-xs text-muted-foreground">Berlaku hingga</span>
      <span className="text-xs font-semibold text-foreground">{formatDokuExpiryDisplay(transaction.doku_expired_date)}</span>
    </div>
  )}

  {/* Link Pembayaran (jika ada) */}
  {transaction.doku_payment_url && (
    <div className="flex items-center justify-between gap-2 pt-1 border-t border-border">
      <span className="text-xs text-muted-foreground">Link Pembayaran</span>
      <div className="flex items-center gap-1">
        <CopyButton text={transaction.doku_payment_url} />
        <a href={isDokuLinkActive ? transaction.doku_payment_url : "#"}
           target={isDokuLinkActive ? "_blank" : undefined}
           rel="noopener noreferrer"
           className={cn("text-xs font-medium flex items-center gap-0.5 transition-colors",
             isDokuLinkActive ? "text-primary hover:text-primary/80" : "text-muted-foreground pointer-events-none opacity-50")}>
          <ExternalLink className="w-3 h-3" /> Buka
        </a>
      </div>
    </div>
  )}
</div>
```

### 5. Tombol Aksi — Ganti "Bayar via DOKU" → "Cek Status Pembayaran"

**Sebelum:**
```tsx
<a href={isDokuLinkActive ? transaction.doku_payment_url : "#"}
   className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold bg-primary text-primary-foreground">
  <ExternalLink className="w-4 h-4" />
  Bayar via DOKU
</a>
```

**Sesudah:**
```tsx
<Button
  className="flex-1 gap-2"
  disabled={checkingDokuStatus}
  onClick={handleCheckDokuStatus}
>
  <RefreshCw className={cn("w-4 h-4", checkingDokuStatus && "animate-spin")} />
  {checkingDokuStatus ? "Memeriksa..." : "Cek Status Pembayaran"}
</Button>
```

Tombol "Kirim Info ke WA" tetap ada sebelahnya (tidak berubah).

### 6. Indikator Auto-Refresh

```tsx
<p className="text-[10px] text-muted-foreground/70 text-center">
  Status diperbarui otomatis setiap 10 detik
  {lastDokuCheck && ` · Terakhir dicek: ${format(lastDokuCheck, "HH:mm:ss", { locale: localeId })}`}
</p>
```

---

## Konteks Bisnis

- Auto-polling 10 detik untuk transaksi DOKU pending **sudah ada** sebelum task ini (useEffect di baris ~899)
- DOKU menggunakan hosted checkout page (Non-SNAP). Nomor VA tidak tersimpan di database,
  nomor VA tersedia saat customer membuka link pembayaran DOKU.
- Webhook DOKU memperbarui status transaksi di Supabase → `fetchTransaction()` akan memperlihatkan status terbaru.

---

## Lihat Juga

[TASK-006 — DOKU VA Number (Pending Backend)](./20260406-0500-MUST-READ-doku-va-number-pending-backend.md)
