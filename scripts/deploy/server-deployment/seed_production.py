"""
IVALORA GADGET - Seed Production Database
1. Buat admin user via Supabase Admin API
2. Seed: branches, user_profiles, user_roles, user_branches
3. Seed: stock_status_labels, warranty_labels
4. Seed: master_products, bonus_items
5. Seed: shipping_settings, payment_methods
"""
import os
import sys, io, os, subprocess, urllib.parse, json
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

try:
    import psycopg2
    import requests
except ImportError:
    subprocess.check_call([sys.executable, '-m', 'pip', 'install', 'psycopg2-binary', 'requests', '-q'])
    import psycopg2
    import requests

PROD_REF         = 'lhizerdgzshgmbygqugu'
PROD_URL         = f'https://{PROD_REF}.supabase.co'
PROD_DB_PASS = os.environ["PROD_DB_PASS"]
SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxoaXplcmRnenNoZ21ieWdxdWd1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3NTkzODE2MywiZXhwIjoyMDkxNTE0MTYzfQ.qHMmIAVx8naiJL_j2iRxg1xNY3D9HoBms0P0KbV9i2A'
PROD_DB_DIRECT   = f'postgresql://postgres:{urllib.parse.quote(PROD_DB_PASS, safe="")}@db.{PROD_REF}.supabase.co:5432/postgres'

ADMIN_EMAIL    = 'bliaditdev@gmail.com'
ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"]
ADMIN_NAME     = 'Admin Ivalora'
BRANCH_ID      = 'f9c66fcb-841f-4966-9afb-5fdbb1513d27'

headers = {
    'apikey': SERVICE_ROLE_KEY,
    'Authorization': f'Bearer {SERVICE_ROLE_KEY}',
    'Content-Type': 'application/json',
}

def ok(msg):     print(f'[OK] {msg}')
def info(msg):   print(f'[..] {msg}')
def warn(msg):   print(f'[!!] {msg}')
def header(msg): print(f'\n--- {msg} ---')


def create_admin_user():
    header('STEP 1: Buat admin user')
    info(f'Creating {ADMIN_EMAIL}...')
    r = requests.post(
        f'{PROD_URL}/auth/v1/admin/users',
        headers=headers,
        json={
            'email': ADMIN_EMAIL,
            'password': ADMIN_PASSWORD,
            'email_confirm': True,
            'user_metadata': {'full_name': ADMIN_NAME},
        }
    )
    if r.status_code in (200, 201):
        user_id = r.json()['id']
        ok(f'User dibuat: {user_id}')
        return user_id
    elif r.status_code == 422:
        info('User sudah ada, ambil ID...')
        r2 = requests.get(
            f'{PROD_URL}/auth/v1/admin/users',
            headers=headers,
            params={'email': ADMIN_EMAIL}
        )
        users = r2.json().get('users', [])
        if users:
            user_id = users[0]['id']
            ok(f'User existing: {user_id}')
            return user_id
        # fallback: cari dari list semua user
        r3 = requests.get(f'{PROD_URL}/auth/v1/admin/users?page=1&per_page=50', headers=headers)
        all_users = r3.json().get('users', [])
        for u in all_users:
            if u.get('email') == ADMIN_EMAIL:
                ok(f'User found: {u["id"]}')
                return u['id']
        warn(f'Tidak bisa ambil user ID')
        return None
    else:
        warn(f'Gagal buat user: {r.status_code} {r.text[:300]}')
        return None


def seed_data(cur, user_id):
    # ── Branch ──────────────────────────────────────────────────
    header('STEP 3: Seed branches')
    cur.execute("""
        INSERT INTO public.branches (
            id, name, code, province, city, district, village,
            postal_code, full_address, phone, is_active, latitude, longitude
        ) VALUES (
            %s, 'Eastern Park', 'EP', 'Jawa Timur', 'Kota Surabaya',
            'Sukolilo', 'Keputih', '60111',
            'Jl. Keputih, Kelurahan Keputih, Kecamatan Sukolilo, Kota Surabaya, Jawa Timur',
            '083192925747', true, -7.281121, 112.789351
        ) ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            is_active = EXCLUDED.is_active;
    """, (BRANCH_ID,))
    ok('Branch: Eastern Park')

    # ── User profiles / roles / branches ────────────────────────
    header('STEP 4: Seed user profiles & roles')
    cur.execute("""
        INSERT INTO public.user_profiles (id, email, full_name, status)
        VALUES (%s, %s, %s, 'active')
        ON CONFLICT (id) DO UPDATE SET
            full_name = EXCLUDED.full_name,
            email     = EXCLUDED.email,
            status    = EXCLUDED.status;
    """, (user_id, ADMIN_EMAIL, ADMIN_NAME))
    ok('user_profiles')

    cur.execute("""
        INSERT INTO public.user_roles (user_id, role)
        VALUES (%s, 'super_admin')
        ON CONFLICT DO NOTHING;
    """, (user_id,))
    ok('user_roles: super_admin')

    cur.execute("""
        INSERT INTO public.user_branches (user_id, branch_id, is_default)
        VALUES (%s, %s, true)
        ON CONFLICT DO NOTHING;
    """, (user_id, BRANCH_ID))
    ok('user_branches: Eastern Park')

    # ── Stock status labels ──────────────────────────────────────
    header('STEP 5: Seed stock_status_labels')
    cur.execute("""
        INSERT INTO public.stock_status_labels
            (key, label, color_hue, color_saturation, color_lightness, sort_order, is_system)
        VALUES
            ('available',   'Tersedia',     142, 71, 45, 1, true),
            ('reserved',    'Dipesan',       38, 92, 50, 2, true),
            ('coming_soon', 'Coming Soon',  210, 60, 50, 3, true),
            ('service',     'Service',      280, 60, 50, 4, true),
            ('sold',        'Terjual',      217, 91, 60, 5, true),
            ('return',      'Retur',          0, 84, 60, 6, true),
            ('lost',        'Hilang',         0,  0, 45, 7, true)
        ON CONFLICT (key) DO NOTHING;
    """)
    ok('stock_status_labels: 7 labels')

    # ── Warranty labels ──────────────────────────────────────────
    header('STEP 6: Seed warranty_labels')
    cur.execute("""
        INSERT INTO public.warranty_labels (key, label) VALUES
            ('resmi_bc',  'Resmi Bea Cukai (BC)'),
            ('ibox',      'Resmi Indonesia (iBox)'),
            ('inter',     'Internasional (Inter)'),
            ('whitelist', 'Whitelist Terdaftar'),
            ('digimap',   'Resmi Indonesia (Digimap)'),
            ('resmi',     'Resmi Apple Indonesia')
        ON CONFLICT (key) DO NOTHING;
    """)
    ok('warranty_labels: 6 labels')

    # ── Master products (accessories) ───────────────────────────
    header('STEP 7: Seed master_products')
    cur.execute("""
        INSERT INTO public.master_products (category, series, warranty_type, is_active) VALUES
            ('accessory', 'U1me Adaptor + Cable MFI',  'resmi', true),
            ('accessory', 'UGREEN Adaptor MFI 20W',    'resmi', true),
            ('accessory', 'U1me Adaptor MFI 20W GaN',  'resmi', true)
        ON CONFLICT DO NOTHING;
    """)
    ok('master_products: 3 accessories')

    # ── Bonus items ──────────────────────────────────────────────
    header('STEP 8: Seed bonus_items')
    cur.execute("""
        INSERT INTO public.bonus_items (name, sort_order, is_active, track_stock) VALUES
            ('Sinyal Permanen',      1, true, false),
            ('Softcase',             2, true, false),
            ('Temperglass',          3, true, false),
            ('Asuransi Pengiriman',  4, true, false),
            ('Garansi Unit 30 Hari', 5, true, false),
            ('Extra Bubble Wrap',    6, true, false)
        ON CONFLICT DO NOTHING;
    """)
    for series, sort_order in [
        ('U1me Adaptor + Cable MFI', 7),
        ('UGREEN Adaptor MFI 20W',   8),
        ('U1me Adaptor MFI 20W GaN', 9),
    ]:
        cur.execute("""
            INSERT INTO public.bonus_items (name, sort_order, is_active, track_stock, master_product_id)
            SELECT %s, %s, true, true, id
            FROM public.master_products WHERE series = %s LIMIT 1
            ON CONFLICT DO NOTHING;
        """, (series, sort_order, series))
    ok('bonus_items: 9 items')

    # ── Shipping settings ────────────────────────────────────────
    header('STEP 9: Seed shipping_settings')
    cur.execute("""
        INSERT INTO public.shipping_settings (
            packing_kayu_global, packing_kayu_jawa, packing_kayu_sumatra,
            packing_kayu_kalimantan, packing_kayu_sulawesi, packing_kayu_ntt,
            packing_kayu_maluku, packing_kayu_papua, enabled_couriers
        ) VALUES (0, 0, 0, 0, 0, 0, 0, 0,
            ARRAY['jne','jnt','sicepat','anteraja','gosend','grabexpress','lalamove']
        ) ON CONFLICT DO NOTHING;
    """)
    ok('shipping_settings')

    # ── Payment methods ──────────────────────────────────────────
    header('STEP 10: Seed payment_methods')
    cur.execute("""
        INSERT INTO public.payment_methods
            (branch_id, name, type, bank_name, account_number, account_name, is_active, sort_order)
        SELECT %s, 'Mandiri', 'bank_transfer', 'Bank Mandiri',
               '1780006318634', 'BAYU LIANO LEADER HA', true, 0
        WHERE NOT EXISTS (
            SELECT 1 FROM public.payment_methods
            WHERE branch_id = %s AND account_number = '1780006318634'
        );
    """, (BRANCH_ID, BRANCH_ID))
    ok('payment_methods: Bank Mandiri 1780006318634')


def main():
    print('=' * 55)
    print('IVALORA GADGET - Seed Production Database')
    print(f'Project: {PROD_REF}')
    print('=' * 55)

    # Step 1: Buat admin user
    user_id = create_admin_user()
    if not user_id:
        print('\n[BERHENTI] Gagal buat/ambil admin user.')
        return

    # Step 2: Connect DB
    header('STEP 2: Connect PostgreSQL')
    try:
        conn = psycopg2.connect(PROD_DB_DIRECT, connect_timeout=15)
        conn.autocommit = True
        cur = conn.cursor()
        ok('Connected to production DB')
    except Exception as e:
        warn(f'Gagal connect DB: {e}')
        return

    try:
        seed_data(cur, user_id)
    except Exception as e:
        warn(f'Error saat seeding: {e}')
        import traceback
        traceback.print_exc()
    finally:
        conn.close()

    print()
    print('=' * 55)
    print('SEEDER SELESAI!')
    print('=' * 55)
    print(f'  Login  : https://ivaloragadget.com')
    print(f'  Email  : {ADMIN_EMAIL}')
    print(f'  Pass   : {ADMIN_PASSWORD}')
    print(f'  Role   : super_admin')
    print(f'  Branch : Eastern Park')


if __name__ == '__main__':
    main()
