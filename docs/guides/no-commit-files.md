# ⛔ FILE YANG TIDAK BOLEH DI-COMMIT KE GITHUB

> **Aturan ini WAJIB diikuti setiap kali Replit melakukan commit ke `portodit/IVALORA-GADGET`.**
> Melanggar aturan ini akan merusak build — styling hilang, TypeScript error, atau project tidak bisa dibuka.

---

## Kenapa File-file Ini Berbahaya?

Replit menjalankan project sebagai **pnpm monorepo** dengan **Tailwind v4** + Vite v7.
Replit menjalankan project sebagai **single package** dengan **Tailwind v3** + Vite standar.

Kedua environment menggunakan **file config yang berbeda dan tidak kompatibel**.
Jika Replit commit config-nya ke GitHub → Replit akan break.

---

## ⛔ DAFTAR LENGKAP FILE YANG TIDAK BOLEH DI-COMMIT

### 🔴 Kritikal — Langsung Merusak Build Replit

| File | Kenapa Dilarang | Insiden |
|------|----------------|---------|
| `src/index.css` | Replit pakai `@import "tailwindcss"` (v4). Replit pakai `@tailwind base/components/utilities` (v3). Commit dari Replit → styling Replit hilang total | 2026-04-03 |
| `postcss.config.js` | Replit pakai format berbeda. Replit sudah fix ke `postcss.config.cjs` dengan `module.exports` | 2026-04-03 |
| `postcss.config.cjs` | Dikelola Replit — jangan dioverwrite dari Replit | 2026-04-03 |
| `package.json` | Replit pakai `catalog:` references dan monorepo scripts — Replit tidak kenal | 2026-04-03 |
| `tsconfig.json` | Replit pakai `references: [{path: "artifacts/..."}]` — invalid di Replit | 2026-04-03 |
| `tsconfig.app.json` | Same — monorepo reference | 2026-04-03 |
| `tsconfig.node.json` | Same — monorepo reference | 2026-04-03 |
| `vite.config.ts` | Format Replit tidak kompatibel dengan Replit | - |
| `tailwind.config.ts` | Replit manage sendiri — jangan dioverwrite | - |
| `pnpm-workspace.yaml` | Config monorepo Replit — tidak ada di Replit | - |
| `components.json` | Shadcn config — Replit manage sendiri | - |

### 🟡 Folder yang TIDAK BOLEH Di-commit

| Folder | Kenapa Dilarang |
|--------|----------------|
| `artifacts/` | Seluruh folder monorepo internal Replit |
| `node_modules/` | Self-explanatory |
| `dist/` | Build output |
| `lib/` | Library internal Replit workspace |
| `.replit` | Config khusus Replit |
| `replit.md` | Dokumentasi internal Replit |
| `attached_assets/` | Folder upload aset Replit |

---

## ⚠️ ATURAN KHUSUS: `src/index.css` vs `src/styles/theme-v4.css`

File ini punya **dua versi berbeda yang keduanya benar di environment masing-masing**:

| Environment | File | Syntax |
|------------|------|--------|
| Replit (GitHub) | `src/index.css` | Tailwind v3 — `@tailwind base/components/utilities` |
| Local / Replit | `src/styles/theme-v4.css` | Tailwind v4 — `@import "tailwindcss"` + `@theme inline` |

### Cara kerjanya:

- `src/index.css` di working tree lokal = **versi Tailwind v4** (sudah diedit)
- Git dikunci pakai `--skip-worktree` → `git pull` tidak akan overwrite file ini
- `src/styles/theme-v4.css` = backup referensi v4 (gitignored), isinya sama dengan `src/index.css` lokal
- `src/styles/theme-v3.css` = versi v3 yang dipakai build platform lain

### Setup sekali (sudah dilakukan):
```bash
git update-index --skip-worktree src/index.css
```
Cek status: `git ls-files -v src/index.css` → harus tampil huruf `S` di depan.

### Jika clone repo baru / skip-worktree hilang:
```bash
# 1. Edit src/index.css: ganti 3 baris @tailwind dengan v4 syntax
#    (lihat isi src/styles/theme-v4.css sebagai referensi)
# 2. Lock lagi:
git update-index --skip-worktree src/index.css
```

### Jika Replit update CSS variables di `src/index.css` (GitHub):
Update manual `src/index.css` lokal di bagian `:root` dan `.dark` supaya tetap sinkron.
Referensi isi v4 tersimpan di `src/styles/theme-v4.css`.

**Aturan ringkas:**
- ✅ `src/index.css` lokal = v4, dikunci skip-worktree, **JANGAN DI-COMMIT**
- ✅ `src/styles/theme-v4.css` = backup referensi v4, gitignored
- ✅ `src/styles/theme-v3.css` = versi v3 untuk build platform lain
- ✅ `src/index.css` di GitHub = milik Replit (v3), tidak pernah kita push

---

## ✅ File yang BOLEH (dan Harus) Di-commit dari Replit

```
src/                    ← SEMUA perubahan kode frontend
  ├── components/       ← OK
  ├── pages/            ← OK
  ├── hooks/            ← OK
  ├── contexts/         ← OK
  ├── lib/              ← OK
  ├── integrations/     ← OK
  ├── assets/           ← OK
  └── App.tsx, main.tsx, dll
  ⚠️  KECUALI: src/index.css → JANGAN DI-COMMIT

public/                 ← Aset statis
supabase/               ← Migrations, seed, edge functions
docs/                   ← Brief, panduan, reference, task log, hasil QA
scripts/                ← Skrip lokal (maintenance, deploy, qa, github)
index.html              ← Jika ada perubahan konten
```

---

## Cara Commit yang Aman (via GitHub REST API)

Selalu gunakan Git Trees API dan **list file secara eksplisit**. Jangan pernah pakai `git add -A` atau `git add .`:

```javascript
// ✅ BENAR — list eksplisit, path flat, tanpa prefix artifacts/
const filesToCommit = [
  'src/pages/admin/NewPage.tsx',
  'src/components/ui/new-component.tsx',
  'src/components/shared/SomeComponent.tsx',
  'docs/tasks/20260403-1000-TASK-xyz.md',
  // ⚠️ TIDAK PERLU: src/index.css — jangan masukkan!
];

// ❌ SALAH — file-file ini TIDAK BOLEH ada di daftar commit
const FORBIDDEN = [
  'src/index.css',          // ← KRITIKAL: Tailwind v4 vs v3
  'package.json',
  'tsconfig.json',
  'tsconfig.app.json',
  'tsconfig.node.json',
  'vite.config.ts',
  'postcss.config.js',
  'postcss.config.cjs',
  'tailwind.config.ts',
  'pnpm-workspace.yaml',
  'components.json',
  // semua path yg mulai dengan 'artifacts/'
];
```

---

## Checklist Wajib Sebelum Setiap Commit

Sebelum push ke GitHub, pastikan **TIDAK ADA** file berikut di daftar commit:

- [ ] ❌ `src/index.css`
- [ ] ❌ `package.json`
- [ ] ❌ `tsconfig*.json` (semua variant)
- [ ] ❌ `vite.config.ts`
- [ ] ❌ `postcss.config.js` atau `postcss.config.cjs`
- [ ] ❌ `tailwind.config.ts`
- [ ] ❌ `pnpm-workspace.yaml`
- [ ] ❌ `components.json`
- [ ] ❌ Path apapun yang diawali `artifacts/`
- [ ] ❌ Path apapun yang diawali `node_modules/`

---

## Riwayat Insiden

| Tanggal | File Penyebab | Dampak | Fix |
|---------|--------------|--------|-----|
| 2026-04-03 | `tsconfig.json`, `package.json` | Replit: TypeScript error, build gagal | Replit fix manual (7 commits) |
| 2026-04-03 | `postcss.config.js` | Replit: Tailwind tidak ter-apply, styling hilang total | Replit ganti ke `postcss.config.cjs` |
| 2026-04-03 | `src/index.css` (v4 syntax) | Replit: `@import "tailwindcss"` tidak dikenal di v3 | Replit ganti ke `@tailwind` directives |

---

> **Ingat**: Jika ragu apakah suatu file boleh di-commit → **JANGAN**, kecuali file itu ada di dalam
> `src/` (bukan `src/index.css`), `public/`, `supabase/`, atau `docs/`.
