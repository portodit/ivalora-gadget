# Skrip Legacy

Skrip sekali pakai dari masa awal development. Mostly untuk debugging server VPS dan
reset password admin. **Sebagian besar sudah tidak relevan** — arsipkan, jangan dipakai
untuk task baru.

## Subfolder

| Folder | Isi |
|--------|-----|
| `auth/` | Cek & reset password admin, generate bcrypt hash, login test |
| `server/` | Start/stop backend, pm2, health check |
| `vps/` | Koneksi SSH/SFTP ke VPS, deploy upload service, update .env |
| `conflicts/` | Deteksi & resolve merge conflict |
| `steps/` | Skrip multi-step berurutan (fix_step1 → fix_step4) |
| `output/` | Output catatan dari eksekusi skrip (tidak di-commit) |
| `lesavi/` | Skrip untuk project LESAVI (repo terpisah) — salinan lama |

## Credential

Semua skrip di sini membaca credential dari env var:

```bash
export VPS_PASS="..."
export PROD_DB_PASS="..."
export SESSION_SECRET="..."
export ADMIN_PASSWORD="..."
```

Lihat [`../../docs/guides/running-scripts.md`](../../docs/guides/running-scripts.md).

## Catatan

- Folder `lesavi/` berisi skrip milik project LESAVI (repo `LESAVI2026`).
  Salinan ini sudah lama dan tidak terawat — pindahkan ke repo LESAVI kalau masih dipakai.
- Semua skrip LESAVI memakai nama database `lesavi_db` dan path `/home/ivalora/LESAVI-SURAMADU`,
  bukan milik Ivalora Gadget.
