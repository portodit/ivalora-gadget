# Dokumentasi Ivalora Gadget

Dokumentasi produk, panduan kerja, dan catatan pengembangan repo ini.

## Struktur

```
docs/
├── briefs/     ← Brief fitur (apa yang mau dibangun, spek, copywriting)
├── guides/     ← Panduan kerja (workflow, setup,Collaboration, aturan commit)
├── reference/  ← Dokumentasi acuan (schema, integrasi, seed, diagnosa)
├── tasks/      ← Log task harian berformat timestamp
├── qa/         ← Brief dan hasil pengujian (QA) + screenshot
└── ops/        ← Dokumentasi operasional (server/VPS, payment gateway, database)
```

## Isi tiap folder

| Folder | Kapan dipakai |
|--------|---------------|
| `briefs/` | requirement fitur, contoh: `doku-payment-brief.md` |
| `guides/` | how-to harian: `workflow.md`, `setup-guide.md`, `no-commit-files.md`, `running-scripts.md` |
| `reference/` | sumber kebenaran yang dibaca ulang sebelum coding (schema, seed, API) |
| `tasks/` | catatan perubahan per tanggal, format `YYYYMMDD-HHMM-TASK-<slug>.md` |
| `qa/` | test plan, hasil uji, dan screenshot per fitur |
| `ops/` | deployment server, payment gateway, perbaikan schema |

## Konvensi penamaan

- Semua file memakai `kebab-case` lowercase.
- Task log: `YYYYMMDD-HHMM-TASK-<slug>.md` (di `tasks/`).
- Dokumen acuan penting: `YYYYMMDD-HHMM-MUST-READ-<slug>.md` (di `reference/`).
- Nomor fase deployment: `phase-<n>-<slug>.md` (di `ops/server-deployment/`).

## Dokumentasi lain

- `scripts/` — skrip operasional: `maintenance/`, `deploy/`, `qa/`, `local-stack/`, `github/`.
  Cara jalankan + daftar env var: [`guides/running-scripts.md`](guides/running-scripts.md).
- `supabase/` — migrations, seed, dan edge functions.

