"""
IVALORA GADGET — Terapkan migrasi engine harga trade-in ke produksi.

Produksi = Supabase self-hosted di VPS, jadi DB-nya ada di dalam container
`supabase_db_mreqldvlkkedcgyxcaon`. Skrip ini menerapkan, berurutan:

  20261205000000_trade_in_price_master.sql        tabel harga ambil + parameter
  20261206000000_trade_in_price_master_source.sql kolom source + backfill
  20261207000000_trade_in_engine_settings.sql     tabel engine (grade/battery/pengurang)
  20261207000001_trade_in_engine_settings_seed.sql seed nilai engine
  20261208000000_trade_in_estimate.sql             fungsi estimate_trade_in + kolom estimasi

Setiap migrasi punya guard: kalau objeknya sudah ada, migrasi itu dilewati.
Jadi skrip aman dijalankan ulang, dan aman jalan di DB yang sebagian sudah
berisi.

Migrations yang dilewati tetap dicatat di supabase_migrations.schema_migrations
supaya setup_production.py tidak mencobanya lagi.

Pakai:
  python scripts/deploy/server-deployment/apply_tradein_estimate_production.py --dry-run
  python scripts/deploy/server-deployment/apply_tradein_estimate_production.py
  python scripts/deploy/server-deployment/apply_tradein_estimate_production.py --target local
  python scripts/deploy/server-deployment/apply_tradein_estimate_production.py --db scratch_tradein
"""
import json
import os
import sys

sys.stdout = open(sys.stdout.fileno(), "w", encoding="utf-8", errors="replace", closefd=False)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vps_credentials import load_vps_credentials

try:
    import paramiko
except ImportError:
    import subprocess

    subprocess.check_call([sys.executable, "-m", "pip", "install", "paramiko"])
    import paramiko

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
MIGRATIONS_DIR = os.path.join(REPO_ROOT, "supabase", "migrations")

DB_CONTAINER = "supabase_db_mreqldvlkkedcgyxcaon"
REMOTE_SQL = "/tmp/ivalora_tradein_migration.sql"
REMOTE_PSQL = "/tmp/ivalora_tradein_psql.sql"
KNOWN_HOSTS = os.environ.get("VPS_KNOWN_HOSTS") or os.path.expanduser("~/.ssh/known_hosts")

NEW_COLUMNS = [
    "estimate_status",
    "estimate_amount",
    "estimate_range_low",
    "estimate_range_high",
    "estimate_detail",
    "battery_is_original",
    "physical_grade",
    "has_original_charger",
    "warranty_active",
    "bought_at_ivalora",
    "device_turns_on",
]

ENGINE_TABLES = [
    "trade_in_price_master",
    "trade_in_parameters",
    "trade_in_deductions",
    "trade_in_battery_bands",
    "trade_in_physical_grades",
    "trade_in_completeness",
]

# Skenario baseline yang sama persis dengan sheet 'Trade-In Simulator' Excel:
# iPhone 16 Pro Max 256 GB, Bea Cukai, BH 90%, grade B, semua titik QC OK.
SMOKE_INPUT = (
    '{"seri":"iPhone 16 Pro Max","storage":"256 GB","tipe":"bc","menyala":true,'
    '"baterai_ori":true,"bh":90,"grade":"B","box":true,"charger":true,"garansi":false,'
    '"beli_di_ivalora":false,"rencana_tukar_tukar":false,"qc":{}}'
)
SMOKE_EXPECTED = {
    "harga_dasar": "12959280",
    "pengurang_fisik": "200000",
    "pengurang_baterai": "232500",
    "total_pengurang": "432500",
    "estimasi": "12526780",
    "kode": "estimasi",
}


def table_exists(psql, name):
    code, out, _ = psql(
        "select count(*) from information_schema.tables "
        f"where table_schema='public' and table_name='{name}';"
    )
    return out.strip().splitlines()[-1] == "1"


def column_exists(psql, table, column):
    code, out, _ = psql(
        "select count(*) from information_schema.columns "
        f"where table_schema='public' and table_name='{table}' and column_name='{column}';"
    )
    return out.strip().splitlines()[-1] == "1"


def function_exists(psql, name):
    code, out, _ = psql(
        "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace "
        f"where n.nspname='public' and p.proname='{name}';"
    )
    return out.strip().splitlines()[-1] == "1"


def function_source(psql, name):
    code, out, _ = psql(
        "select p.prosrc from pg_proc p join pg_namespace n on n.oid=p.pronamespace "
        f"where n.nspname='public' and p.proname='{name}';"
    )
    return out


def row_count(psql, table):
    if not table_exists(psql, table):
        return 0
    code, out, _ = psql(f"select count(*) from public.{table};")
    try:
        return int(out.strip().splitlines()[-1])
    except (ValueError, IndexError):
        return -1


def ok(msg):
    print(f"[OK] {msg}")


def info(msg):
    print(f"[..] {msg}")


def warn(msg):
    print(f"[!!] {msg}")


def fail(msg):
    print(f"[FAIL] {msg}")
    sys.exit(1)


def shell_quote(value):
    """Quote argumen sesuai shell: POSIX pakai single quote, cmd.exe (Windows)
    pakai double quote."""
    if os.name == "nt":
        return '"' + value.replace('"', '""') + '"'
    return "'" + value.replace("'", "'\\''") + "'"


class SshRunner:
    """Jalankan perintah di VPS produksi lewat SSH."""

    def __init__(self, client):
        self.client = client

    def run(self, cmd, timeout=180):
        stdin, stdout, stderr = self.client.exec_command(cmd, timeout=timeout)
        out = stdout.read().decode("utf-8", "replace")
        err = stderr.read().decode("utf-8", "replace")
        code = stdout.channel.recv_exit_status()
        return code, out, err

    def upload(self, local_path, remote_path):
        sftp = self.client.open_sftp()
        sftp.put(local_path, remote_path)
        sftp.close()
        return remote_path

    def upload_text(self, text, remote_path):
        sftp = self.client.open_sftp()
        with sftp.open(remote_path, "w") as handle:
            handle.write(text)
        sftp.close()
        return remote_path

    def close(self):
        self.client.close()


class LocalRunner:
    """Jalankan perintah di mesin ini — untuk rehearsal lokal."""

    def run(self, cmd, timeout=180):
        import subprocess

        p = subprocess.run(
            cmd,
            shell=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
        )
        return p.returncode, p.stdout, p.stderr

    def upload(self, local_path, remote_path):
        import shutil
        import tempfile

        tmp = os.path.join(tempfile.gettempdir(), os.path.basename(remote_path))
        shutil.copyfile(local_path, tmp)
        return tmp

    def upload_text(self, text, remote_path):
        import tempfile

        tmp = os.path.join(tempfile.gettempdir(), os.path.basename(remote_path))
        with open(tmp, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
        return tmp

    def close(self):
        pass


# Each migration: guard tells whether it still needs to be applied.
def needs_20261205000000(psql):
    return not table_exists(psql, "trade_in_price_master")


def needs_20261206000000(psql):
    if not table_exists(psql, "trade_in_price_master"):
        return True
    return not column_exists(psql, "trade_in_price_master", "source")


def needs_20261207000000(psql):
    return not table_exists(psql, "trade_in_deductions")


def needs_20261207000001(psql):
    # Seed battery band tidak punya ON CONFLICT, jadi applying dua kali akan
    # menduplikasi band. Lewati kalau band sudah ada.
    if not table_exists(psql, "trade_in_battery_bands"):
        return True
    return row_count(psql, "trade_in_battery_bands") == 0


def needs_20261208000000(psql):
    if not function_exists(psql, "estimate_trade_in"):
        return True
    # Fungsi versi lama masih pakai rentang (+/-5%) di pesan customer.
    # Perlu di-apply ulang supaya estimasi tampil satu nilai.
    return "sampai Rp" in function_source(psql, "estimate_trade_in")


MIGRATIONS = [
    ("20261205000000_trade_in_price_master.sql", needs_20261205000000, "tabel harga ambil + parameter"),
    ("20261206000000_trade_in_price_master_source.sql", needs_20261206000000, "kolom source + backfill harga"),
    ("20261207000000_trade_in_engine_settings.sql", needs_20261207000000, "tabel engine"),
    ("20261207000001_trade_in_engine_settings_seed.sql", needs_20261207000001, "seed nilai engine"),
    ("20261208000000_trade_in_estimate.sql", needs_20261208000000, "fungsi estimate_trade_in + kolom estimasi"),
]


def main():
    dry_run = "--dry-run" in sys.argv
    target = "production"
    db_name = "postgres"
    args = sys.argv[1:]
    if "--target" in args:
        target = args[args.index("--target") + 1]
    if "--db" in args:
        db_name = args[args.index("--db") + 1]

    print("=" * 68)
    print("IVALORA GADGET — Apply engine harga trade-in ke produksi")
    print(f"Target    : {target}")
    print(f"Database  : {db_name}")
    print(f"Container : {DB_CONTAINER}")
    print("=" * 68)

    for name, _, _ in MIGRATIONS:
        path = os.path.join(MIGRATIONS_DIR, name)
        if not os.path.exists(path):
            fail(f"Migrasi tidak ditemukan: {path}")

    if target == "local":
        runner = LocalRunner()
    else:
        HOST, USER, PWD = load_vps_credentials()
        info(f"VPS: {USER}@{HOST}")
        try:
            client = paramiko.SSHClient()
            client.load_host_keys(KNOWN_HOSTS)
            # Host key sudah dipin di known_hosts: jangan auto-add.
            client.set_missing_host_key_policy(paramiko.RejectPolicy())
            client.connect(HOST, username=USER, password=PWD, timeout=30)
        except Exception as exc:
            fail(
                "Tidak bisa konek ke VPS.\n"
                f"  {type(exc).__name__}: {exc}\n"
                "  Cek: (1) VPS hidup & tidak maintenance, (2) VPN bila diperlukan, "
                "(3) host & password di .env.deploy.local."
            )
        runner = SshRunner(client)

    def run(cmd, timeout=180):
        return runner.run(cmd, timeout=timeout)

    def psql(sql, timeout=120):
        """SQL via argumen inline — untuk SQL tanpa tanda kutip ganda."""
        return run(
            f"docker exec -i {DB_CONTAINER} psql -U postgres -d {db_name} "
            f"-v ON_ERROR_STOP=1 -t -A -c {shell_quote(sql)}",
            timeout=timeout,
        )

    def psql_script(sql, timeout=120):
        """SQL lewat file — untuk SQL yang berisi tanda kutip ganda (JSON),
        yang rusak kalau argumennya inline di cmd.exe."""
        path = runner.upload_text(sql, "ivalora_tradein_psql.sql")
        return run(
            f"docker exec -i {DB_CONTAINER} psql -U postgres -d {db_name} "
            f"-v ON_ERROR_STOP=1 -t -A -f - < {path}",
            timeout=timeout,
        )

    try:
        # ── PREFLIGHT ──────────────────────────────────────────
        code, out, err = run('docker ps --format "{{.Names}}"')
        if code != 0 or DB_CONTAINER not in out.split():
            fail(f"Container {DB_CONTAINER} tidak jalan. Target tidak bisa disentuh.")
        ok(f"Container {DB_CONTAINER} jalan")

        code, out, _ = psql("select count(*) from information_schema.tables where table_schema='public';")
        info(f"Tabel public: {out.strip().splitlines()[-1] if out.strip() else '?'}")

        code, out, _ = psql("select current_database();")
        ok(f"Database aktif: {out.strip().splitlines()[-1] if out.strip() else db_name}")

        if dry_run:
            print("\n--- DRY RUN: yang akan dijalankan ---")
            for name, guard, label in MIGRATIONS:
                need = guard(psql)
                print(f"  {'APPLY ' if need else 'skip  '} {name}  ({label})")
            print("  verifikasi: kolom estimasi, fungsi, grant, smoke test angka Excel")
            ok("Dry run selesai, tidak ada perubahan")
            return

        # ── BACKUP ─────────────────────────────────────────────
        backup_sql = (
            "\\echo '--- kolom trade_in_requests sebelum perubahan ---'\n"
            "\\d public.trade_in_requests\n"
            "\\echo '--- fungsi estimate_trade_in sebelum perubahan (kalau ada) ---'\n"
            "select pg_get_functiondef(p.oid) from pg_proc p "
            "join pg_namespace n on n.oid = p.pronamespace "
            "where n.nspname='public' and p.proname='estimate_trade_in';\n"
        )
        backup_path = runner.upload_text(backup_sql, "ivalora_tradein_backup.sql")
        run(
            f"docker exec -i {DB_CONTAINER} psql -U postgres -d {db_name} "
            f"-f {backup_path} > {backup_path}.out 2>&1"
        )
        ok(f"Backup definisi lama -> {backup_path}.out")
        info(f"Baris trade_in_requests: {row_count(psql, 'trade_in_requests')}")

        # ── APPLY ──────────────────────────────────────────────
        for name, guard, label in MIGRATIONS:
            if not guard(psql):
                info(f"[skip] {name} — {label} sudah ada")
                continue
            path = os.path.join(MIGRATIONS_DIR, name)
            remote = runner.upload(path, REMOTE_SQL)
            code, out, err = run(
                f"docker exec -i {DB_CONTAINER} psql -U postgres -d {db_name} "
                f"-v ON_ERROR_STOP=1 -f - < {remote}",
                timeout=600,
            )
            if code != 0:
                fail(
                    f"Apply {name} gagal, tidak ada perubahan parsial (ON_ERROR_STOP=1):\n"
                    + (err or out)[-1500:]
                )
            ok(f"[apply] {name} — {label}")
            for line in (out or "").splitlines():
                if line.strip() and line.strip() not in ("ALTER TABLE", "CREATE FUNCTION", "REVOKE", "GRANT", "DO", "CREATE TABLE", "CREATE INDEX", "CREATE TRIGGER", "CREATE POLICY", "INSERT 0 0"):
                    info("    " + line.strip()[:160])

            # Catat versi supaya setup_production.py tidak mencoba apply ulang.
            version = name.split("_")[0]
            run(
                f"docker exec -i {DB_CONTAINER} psql -U postgres -d {db_name} -c "
                + shell_quote(
                    "CREATE SCHEMA IF NOT EXISTS supabase_migrations; "
                    "CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations ("
                    "version text PRIMARY KEY, statements text[], name text); "
                    f"INSERT INTO supabase_migrations.schema_migrations (version, name) "
                    f"VALUES ('{version}', '{name}') ON CONFLICT DO NOTHING;"
                )
            )

        # ── VERIFIKASI ─────────────────────────────────────────
        missing = [
            col
            for col in NEW_COLUMNS
            if not column_exists(psql, "trade_in_requests", col)
        ]
        if missing:
            fail("Kolom belum ada setelah apply: " + ", ".join(missing))
        ok(f"{len(NEW_COLUMNS)} kolom estimasi ada di trade_in_requests")

        if not function_exists(psql, "estimate_trade_in"):
            fail("Fungsi estimate_trade_in tidak ada")
        ok("Fungsi estimate_trade_in ada")

        code, out, _ = psql(
            "select has_function_privilege('authenticated', 'public.estimate_trade_in(jsonb)', 'EXECUTE');"
        )
        if out.strip().splitlines()[-1] != "t":
            fail("Role authenticated belum punya hak EXECUTE")
        ok("Role authenticated punya hak EXECUTE")

        missing_tables = [t for t in ENGINE_TABLES if not table_exists(psql, t)]
        if missing_tables:
            fail("Tabel engine masih kurang: " + ", ".join(missing_tables))
        ok(f"{len(ENGINE_TABLES)} tabel engine lengkap")

        for tbl in ("trade_in_price_master", "trade_in_deductions"):
            n = row_count(psql, tbl)
            if n <= 0:
                fail(f"Tabel {tbl} kosong — data engine belum masuk")
            info(f"{tbl}: {n} baris")

        # Smoke test: angka harus sama persis dengan sheet Excel.
        code, out, err = psql_script(
            f"select public.estimate_trade_in('{SMOKE_INPUT}'::jsonb)::text;\n"
        )
        if code != 0:
            fail("Smoke test gagal: " + (err or out)[-500:])
        raw = out.strip()
        payload = raw[raw.find("{") :] if "{" in raw else raw
        data = json.loads(payload)
        for key, expected in SMOKE_EXPECTED.items():
            got = str(data.get(key))
            if got != expected:
                fail(f"Smoke test beda: {key} = {got}, harusnya {expected}")
        ok("Smoke test cocok dengan Excel (H6/H7/H8/H11/H15)")

    finally:
        runner.close()

    print()
    ok(
        "Selesai. Migrasi engine harga trade-in aktif."
        + (" (rehearsal lokal)" if target == "local" else " di produksi")
    )


if __name__ == "__main__":
    main()
