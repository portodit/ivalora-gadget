# QA Tests — Ivalora Gadget

Folder ini berisi semua brief dan hasil pengujian fitur Ivalora Gadget Admin.
Skrip eksekusi QA ada di `scripts/qa/`.

## Struktur

```
docs/qa/
├── README.md              ← Panduan (file ini)
├── features/              ← Per fitur: brief/ (rencana) + results/ (hasil & screenshot)
│   └── manajemen_stok/
│       ├── brief/
│       └── results/
└── results/               ← Hasil pengujian umum (screenshot, log CSV)

scripts/qa/                ← Skrip QA (cek DB, inject data, e2e)
```

## Konvensi Penamaan

`{nomor urut}-{slug-fitur}.md`

Contoh: `002-tambah-stok-imei.md`

## Status Ikon

| Ikon | Arti |
|------|------|
| ✅   | Pass |
| ❌   | Fail |
| ⚠️   | Warning / partial |
| 🔄   | In Progress |
| ⏳   | Pending |
