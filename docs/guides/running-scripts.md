# Menjalankan Skrip Repo

Semua skrip di `scripts/` membaca credential dari **environment variable**, bukan dari file di dalam repo.
Salin `.env.example` → `.env.local` dan isi nilainya, atau export manual per terminal.

## Env var yang dipakai

| Env var | Dipakai oleh |
|---------|--------------|
| `SUPABASE_ACCESS_TOKEN` | `scripts/maintenance/supabase/remote_sql_fix.cjs`, `scripts/deploy/server-deployment/setup_production.py` |
| `SUPABASE_SERVICE_ROLE_KEY` | `scripts/qa/*`, `scripts/maintenance/check-*.cjs`, `scripts/deploy/server-deployment/migrate-supabase.sh` |
| `SUPABASE_URL` | `scripts/qa/get_session.ts`, `scripts/qa/setup_test_user.ts` |
| `VPS_HOST`, `VPS_USER`, `VPS_PASS` | `scripts/legacy/*`, `scripts/deploy/server-deployment/phase*.py`, `run-migration.bat` |
| `PROD_DB_PASS` | `scripts/deploy/server-deployment/setup_production.py`, skrip legacy LESAVI |
| `SESSION_SECRET` | skrip legacy LESAVI (`start_final.py`, `fix_step*.py`, `quick_start.py`) |
| `ADMIN_PASSWORD` | skrip yang reset password admin (`fix_password.py`, `update_password.py`, `fix_step3/4.py`) |
| `API_SECRET` | upload service (`scripts/deploy/server-vps-*.js`, `sftp_vps_env.py`) |
| `QA_SESSION_DATA` | skrip QA berbasis Playwright (`scripts/qa/debug_*.{js,py}`, `qa_add_stock_e2e.py`) |
| `QA_TEST_EMAIL`, `QA_TEST_PASSWORD`, `QA_TEST_OTP` | `scripts/qa/get_session.ts`, `scripts/qa/setup_test_user.ts` |
| `GITHUB_TOKEN` | `scripts/github/push-to-github.mjs` |

## Contoh

```bash
# PowerShell
$env:VPS_PASS = "..."
python scripts/deploy/server-deployment/phase1_diagnose.py

# Bash
export SUPABASE_ACCESS_TOKEN="sbp_..."
node scripts/maintenance/supabase/remote_sql_fix.cjs
```

Skrip yang butuh credential akan berhenti dengan pesan jelas kalau env var-nya belum di-set.

## Catatan

- `.env`, `.env.local`, dan `.env.*` sudah masuk `.gitignore` — jangan pernah di-commit.
- `.env.example` hanya berisi nama variabel dan placeholder, aman untuk di-commit.
- Kalau credential bocor (pernah ter-commit atau terkirim), **rotasi di Supabase Dashboard** — menghapus dari file tidak cukup.
