# Ivalora Gadget

Aplikasi Point of Sale & toko online untuk Ivalora Gadget — React + Vite + TypeScript + Supabase.

## Menjalankan

```bash
npm install
npm run dev        # dev server http://localhost:5173
npm run build      # typecheck + build production
npm run preview    # preview hasil build
npm run test       # unit test (vitest)
```

Stack lokal (Postgres + Supabase + Edge Functions) dijalankan lewat skrip di `scripts/local-stack/` dan `scripts/local-db/`.

## Struktur repo

```
src/       Kode aplikasi (components, pages, contexts, hooks, lib, integrations)
public/    Aset statis
supabase/  Migrations, seed.sql, edge functions
tests/     Unit test (vitest)
scripts/   Skrip operasional
  ├── maintenance/  Perbaikan data & katalog
  ├── deploy/       Deployment server (VPS, self-hosted Supabase)
  ├── qa/           Skrip pengujian
  ├── local-stack/  Stack lokal (Supabase + Postgres + Edge Functions)
  ├── local-db/     Setup & reset database lokal
  ├── github/       Helper push ke GitHub
  └── legacy/       Skrip sekali pakai (auth, server, vps, conflicts, steps)
docs/      Dokumentasi (briefs, guides, reference, tasks, qa, ops)
```

Dokumentasi lengkap: [`docs/README.md`](docs/README.md).
Cara menjalankan skrip + daftar env var: [`docs/guides/running-scripts.md`](docs/guides/running-scripts.md).

## Environment

Salin `.env.example` menjadi `.env.local` lalu isi:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

Skrip di `scripts/` juga butuh credential lewat env var (`VPS_PASS`, `SUPABASE_ACCESS_TOKEN`, dll).
Semua file `.env*` tidak di-commit (lihat `.gitignore`).
