# TASK — Success Dialog Checklist Redesign + Review Proof Re-upload

**Tanggal:** 2026-04-27
**Commit:** `9dfe9c3`
**File:** `src/pages/admin/transaksi/TransaksiDetailPage.tsx`

---

## Latar Belakang

UI "Transaksi Berhasil" dialog di halaman detail transaksi terlihat jelek. Pakai box hijau tua dengan emoji + `<li>` list style. Tombol Google Maps pakai `MapPin` icon, tidak ada penanda label sudah/sudah upload bukti review, dan admin tidak bisa ganti bonus kalau salah pilih adaptor.

---

## Cakupan Pekerjaan

### 1. Checklist UI Redesign (Success Dialog)

**Sebelum:**
```tsx
<div className="rounded-xl bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 p-4 space-y-2.5">
  <p className="text-xs font-semibold text-green-700 dark:text-green-300">📋 Checklist Setelah Transaksi:</p>
  <ul className="space-y-1.5 text-[11px] text-green-700 dark:text-green-300 leading-relaxed">
    <li>...</li>
    ...
  </ul>
  <a className="flex items-center justify-center gap-1.5 w-full py-2 rounded-lg ...">
    <MapPin className="w-3.5 h-3.5" />
    Buka Google Maps — {transaction.branches.name}
  </a>
</div>
```

**Sesudah:**
```tsx
{/* ── Checklist & Google Maps CTA ── */}
<div className="space-y-3">
  <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Checklist Setelah Transaksi</p>
  <div className="rounded-xl border border-border bg-muted/20 divide-y divide-border overflow-hidden text-[11px]">
    <div className="flex items-center gap-2.5 px-3 py-2.5">
      <span className="text-base">😊</span>
      <span className="text-foreground font-medium">Ucapkan terima kasih &amp; tunjukkan senyum terbaik</span>
    </div>
    {/* ... 3 items lagi ... */}
  </div>

  {transaction?.branches?.google_maps_url && (
    <a className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-red-50 hover:bg-red-100 ... border border-red-200 dark:border-red-800 transition-colors">
      <img src="/images/google-maps.png" alt="Google Maps" className="w-4 h-4 object-contain" />
      <span className="text-xs font-bold text-red-700 dark:text-red-300">Buka Google Maps — {transaction.branches.name}</span>
    </a>
  )}
</div>
```

**Perubahan:**
- Hapus `bg-green-50` → pakai neutral card dengan `divide-y` dividers
- Hapus emoji di `<ul>` → div-based flex layout
- Tombol Google Maps: `bg-red-50` (bukan hijau) + `google-maps.png` logo (bukan `MapPin` icon)

### 2. Review Proof Re-upload (1x Allowed)

**State baru:**
```tsx
const [bonusClaimUpdated, setBonusClaimUpdated] = useState(false);
```

**Flow:**

```
Sudah klaim (bonusClaim != null)
  └─ Tampilkan badge "Selesai" + adaptor yang dipilih + toggle "Lihat Bukti"
  └─ Jika !bonusClaimUpdated → tampilkan tombol "Ganti Bonus (Salah Pilih)"
       └─ Klik → setBonusClaimUpdated(true) → mode edit
            - Pilihan adaptor (jika >1)
            - Upload ulang bukti
            - Tombol "Batal" / "Simpan Perubahan"
       └─ Submit → UPDATE existing record (TIDAK insert ledger baru)
  └─ Jika bonusClaimUpdated=false → tombol tidak tampil (1x only)
```

**Sesudah klaim pertama → UPDATE flow (bukan INSERT):**
```tsx
if (bonusClaimUpdated && bonusClaim) {
  // UPDATE — ganti bukti / adaptor (1x diperbolehkan)
  const { error: updErr } = await supabase
    .from("transaction_bonus_claims" as never)
    .update({
      chosen_bonus_id: finalBonusId,
      review_proof_url: uploaded.url,
    } as never)
    .eq("id", bonusClaim.id);
  if (updErr) throw new Error(updErr.message);
  toast({ title: "Bukti klaim berhasil diperbarui!" });
} else {
  // INSERT — klaim pertama kali (kurangi stok adaptor)
  ...
}
```

### 3. Asset Baru

- File: `public/images/google-maps.png` (copy dari `Downloads/google-maps.png`)
- Referensi: `<img src="/images/google-maps.png" .../>`

---

## Aturan Penting

### `movement_type` untuk `accessory_stock_ledger`

| Nilai | Pakai untuk |
|---|---|
| `purchase` | Stok masuk |
| `direct_sale` | Terjual via POS |
| `bonus_sale` | Terjual sebagai bonus klaim ulasan Google Maps |
| `adjustment` | Penyesuaian manual |

**JANGAN pakai `sale` atau `bonus_claim` — tidak ada di CHECK constraint dan akan gagal silent.**

---

## Testing Checklist

- [ ] Success dialog menampilkan checklist dengan layout baru (tanpa box hijau)
- [ ] Tombol Google Maps pakai logo `google-maps.png` (merah, bukan icon MapPin hijau)
- [ ] Bonus claim sudah diklaim → badge "Selesai" muncul
- [ ] Tombol "Ganti Bonus" muncul di bawah bukti klaim
- [ ] Klik "Ganti Bonus" → mode edit terbuka
- [ ] Submit edit → record di-`UPDATE`, stok adaptor TIDAK dikurangi lagi
- [ ] Klaim baru (INSERT) → stok adaptor tetap dikurangi

---

## Commit Reference

```
9dfe9c3 feat(bonus-claim-ui): redesign success checklist + add 1x re-upload for review proof
```
