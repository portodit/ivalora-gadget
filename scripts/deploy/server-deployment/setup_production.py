"""
IVALORA GADGET - Setup Production Supabase
1. Jalankan semua migrations ke production DB via psycopg2 (direct PostgreSQL)
2. Deploy semua 9 edge functions via npx supabase
3. Set semua secrets di production
"""
import os
import sys, io, os, subprocess, json, time, urllib.parse

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

try:
    import psycopg2
    import psycopg2.extensions
except ImportError:
    print("Installing psycopg2...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "psycopg2-binary", "-q"])
    import psycopg2

PROJECT_ROOT   = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MIGRATIONS_DIR = os.path.join(PROJECT_ROOT, "supabase", "migrations")
FUNCTIONS_DIR  = os.path.join(PROJECT_ROOT, "supabase", "functions")

# ── PRODUCTION CONFIG ─────────────────────────────────────────
PROD_REF      = "lhizerdgzshgmbygqugu"
PROD_DB_PASS = os.environ["PROD_DB_PASS"]
PROD_DB_URL   = f"postgresql://postgres.{PROD_REF}:{urllib.parse.quote(PROD_DB_PASS, safe='')}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"
PROD_DB_DIRECT = f"postgresql://postgres:{urllib.parse.quote(PROD_DB_PASS, safe='')}@db.{PROD_REF}.supabase.co:5432/postgres"

# Personal access token (works untuk semua project milik akun ini)
ACCESS_TOKEN = os.environ["SUPABASE_ACCESS_TOKEN"]
DEV_REF       = "mreqldvlkkedcgyxcaon"

# ── Load PEM keys ─────────────────────────────────────────────
def load_file(filename):
    path = os.path.join(PROJECT_ROOT, filename)
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8") as f:
            return f.read().strip()
    return None

PROD_PRIVATE_KEY = load_file("merchant_private_prod_pkcs8.pem")
PROD_PUBLIC_KEY  = load_file("merchant_public.pem")

# ── Secrets (isi yang masih kosong) ──────────────────────────
# NOTE: DOKU_CLIENT_ID & DOKU_SECRET_KEY untuk production
# Kalau sama dengan dev, copy dari project dev
# Kalau beda, edit di sini
PROD_SECRETS = {
    "DOKU_CLIENT_ID":            "GANTI_DOKU_CLIENT_ID_PRODUCTION",
    "DOKU_SECRET_KEY":           "GANTI_DOKU_SECRET_KEY_PRODUCTION",
    "DOKU_ENV":                  "production",
    "SMTP_USER":                 "GANTI_SMTP_USER",
    "SMTP_PASS":                 "GANTI_SMTP_PASS",
    "DOKU_MERCHANT_PRIVATE_KEY": PROD_PRIVATE_KEY or "MISSING",
    "DOKU_MERCHANT_PUBLIC_KEY":  PROD_PUBLIC_KEY  or "MISSING",
}

def ok(msg):   print(f"[OK] {msg}")
def info(msg): print(f"[..] {msg}")
def warn(msg): print(f"[!!] {msg}")

def run(cmd, cwd=PROJECT_ROOT, extra_env=None):
    env = os.environ.copy()
    env["SUPABASE_ACCESS_TOKEN"] = ACCESS_TOKEN
    if extra_env:
        env.update(extra_env)
    r = subprocess.run(cmd, cwd=cwd, capture_output=True,
                       text=True, encoding="utf-8", errors="replace",
                       env=env, shell=True)
    return r

# ─────────────────────────────────────────────────────────────
def main():
    print("=" * 60)
    print("IVALORA GADGET — Setup Production Supabase")
    print(f"Project  : {PROD_REF}")
    print(f"Migrations: {MIGRATIONS_DIR}")
    print("=" * 60)

    # ── STEP 1: Test koneksi DB ───────────────────────────────
    print("\n--- STEP 1: Test koneksi PostgreSQL ---")
    conn = None
    for db_url in [PROD_DB_URL, PROD_DB_DIRECT]:
        try:
            info(f"Trying: {db_url[:60]}...")
            conn = psycopg2.connect(db_url, connect_timeout=15)
            conn.autocommit = True
            cur = conn.cursor()
            cur.execute("SELECT version()")
            ver = cur.fetchone()[0]
            ok(f"Koneksi berhasil: {ver[:50]}")
            break
        except Exception as e:
            warn(f"Gagal: {e}")
            conn = None

    if not conn:
        warn("Tidak bisa konek ke production DB. Cek password dan network.")
        warn("Lanjut ke step functions saja...")
    else:
        # ── STEP 2: Jalankan semua migrations ────────────────
        print("\n--- STEP 2: Run Migrations via PostgreSQL ---")
        cur = conn.cursor()

        # Buat schema + tracking table kalau belum ada
        cur.execute("CREATE SCHEMA IF NOT EXISTS supabase_migrations;")
        cur.execute("""
            CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (
                version text PRIMARY KEY,
                statements text[],
                name text
            );
        """)

        migration_files = sorted([
            f for f in os.listdir(MIGRATIONS_DIR) if f.endswith(".sql")
        ])
        info(f"Total migration files: {len(migration_files)}")

        ok_count = skip_count = err_count = 0
        for mf in migration_files:
            version = mf.split("_")[0]
            path    = os.path.join(MIGRATIONS_DIR, mf)
            with open(path, "r", encoding="utf-8") as f:
                sql = f.read().strip()
            if not sql:
                skip_count += 1
                continue

            # Cek apakah sudah pernah dijalankan
            try:
                cur.execute(
                    "SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = %s",
                    (version,)
                )
                if cur.fetchone():
                    print(f"  [skip] {mf} (sudah ada)")
                    skip_count += 1
                    continue
            except Exception:
                pass  # tabel belum ada, lanjut

            try:
                cur.execute(sql)
                # Tandai sebagai sudah dijalankan
                try:
                    cur.execute(
                        "INSERT INTO supabase_migrations.schema_migrations (version, name) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                        (version, mf)
                    )
                except Exception:
                    pass
                print(f"  [OK]   {mf}")
                ok_count += 1
            except Exception as e:
                err_msg = str(e).strip().split("\n")[0][:100]
                if "already exists" in err_msg.lower() or "duplicate" in err_msg.lower():
                    print(f"  [skip] {mf} (sudah ada: {err_msg[:60]})")
                    skip_count += 1
                    conn = psycopg2.connect(PROD_DB_DIRECT, connect_timeout=15)
                    conn.autocommit = True
                    cur = conn.cursor()
                else:
                    warn(f"  {mf}: {err_msg}")
                    err_count += 1
                    # Reconnect setelah error
                    try:
                        conn.rollback()
                    except Exception:
                        try:
                            conn = psycopg2.connect(PROD_DB_DIRECT, connect_timeout=15)
                            conn.autocommit = True
                            cur = conn.cursor()
                        except Exception:
                            pass

        print()
        ok(f"Migrations: {ok_count} berhasil, {skip_count} skip, {err_count} error")
        conn.close()

    # ── STEP 3: Link CLI ke production ───────────────────────
    print("\n--- STEP 3: Link CLI ke production ---")
    r = run(f"npx supabase link --project-ref {PROD_REF} --password \"{PROD_DB_PASS}\"")
    if r.returncode == 0 or "already linked" in (r.stdout + r.stderr).lower():
        ok("Linked ke production")
    else:
        info(r.stdout[-300:] + r.stderr[-200:])

    # ── STEP 4: Deploy Edge Functions ─────────────────────────
    print("\n--- STEP 4: Deploy 9 Edge Functions ---")
    functions = [
        ("doku-callback",        True),   # (name, no-verify-jwt)
        ("doku-check-order",     False),
        ("doku-create-checkout", False),
        ("doku-snap-token",      False),
        ("doku-void-checkout",   False),
        ("get-recaptcha-sitekey",True),
        ("manage-customer",      False),
        ("send-login-otp",       False),
        ("smtp-manage",          False),
        ("verify-login-otp",     False),
    ]

    fn_ok = fn_err = 0
    for fn_name, no_verify in functions:
        info(f"Deploying {fn_name}...")
        jwt_flag = "--no-verify-jwt" if no_verify else ""
        r = run(f"npx supabase functions deploy {fn_name} {jwt_flag} --project-ref {PROD_REF}")
        out = (r.stdout + r.stderr)[-300:]
        if r.returncode == 0:
            ok(f"  {fn_name}")
            fn_ok += 1
        else:
            warn(f"  {fn_name}: {out[-150:]}")
            fn_err += 1

    print()
    ok(f"Functions: {fn_ok}/9 deployed, {fn_err} error")

    # ── STEP 5: Set Secrets ───────────────────────────────────
    print("\n--- STEP 5: Set Secrets di production ---")

    # Filter yang masih placeholder
    placeholders = [k for k, v in PROD_SECRETS.items()
                    if v.startswith("GANTI_") or v == "MISSING"]
    ready        = {k: v for k, v in PROD_SECRETS.items()
                    if not k in [p for p in placeholders]}

    if placeholders:
        warn(f"Secrets berikut perlu diisi manual: {placeholders}")
        warn("Edit PROD_SECRETS di bagian atas script ini, lalu jalankan ulang")

    if ready:
        info(f"Setting {len(ready)} secrets: {list(ready.keys())}")
        # Set satu per satu untuk menghindari masalah escaping multiline
        for key, val in ready.items():
            # Tulis ke temp file untuk menghindari shell escaping issues
            tmp = os.path.join(PROJECT_ROOT, ".tmp_secret")
            with open(tmp, "w", encoding="utf-8") as f:
                f.write(f"{key}={val}\n")
            r = run(f"npx supabase secrets set --env-file .tmp_secret --project-ref {PROD_REF}")
            os.remove(tmp)
            if r.returncode == 0:
                ok(f"  {key} set")
            else:
                warn(f"  {key}: {(r.stdout + r.stderr)[-100:]}")

    # ── STEP 6: Re-link ke dev ────────────────────────────────
    print("\n--- STEP 6: Re-link CLI ke development ---")
    r = run(f"npx supabase link --project-ref {DEV_REF}")
    ok("CLI kembali ke development")

    # ── STEP 7: Build production frontend ────────────────────
    print("\n--- STEP 7: Build frontend (production mode) ---")
    info("pnpm build  →  pakai .env.production otomatis...")
    r = run("pnpm build", cwd=PROJECT_ROOT)
    if r.returncode == 0:
        ok("Build production berhasil!")
        print(r.stdout[-400:])
    else:
        warn("Build gagal:")
        print(r.stderr[-500:])

    print("\n" + "=" * 60)
    print("Setup Production SELESAI!")
    print("=" * 60)
    print(f"""
Ringkasan:
  DB Migrations : jalankan ulang kalau ada error
  Edge Functions: {fn_ok}/9 deployed
  Secrets       : {len(ready)} set, {len(placeholders)} perlu diisi manual

Langkah berikutnya:
  1. Isi PROD_SECRETS yang masih placeholder (DOKU, SMTP)
     lalu jalankan ulang script ini

  2. Deploy ke VPS:
     python phase2_deploy.py

  3. Akses: http://210.79.190.214 atau http://ivaloragadget.com
""")

if __name__ == "__main__":
    main()
