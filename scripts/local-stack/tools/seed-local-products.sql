-- ============================================================
-- IVALORA — seed produk lokal (khusus stack dev lokal)
--
-- Seed resmi (supabase/seed.sql) sengaja tidak berisi produk: katalog
-- lama hanya ada di DB Supabase Cloud (sudah tidak ada), dan file seed
-- itu dibuat sebelum produk masuk. File ini mengisi master_products,
-- catalog_products, dan stock_units supaya halaman Master Produk dan
-- Katalog lokal tidak kosong.
--
-- Idempoten: id dihitung dari md5(kunci), jadi file ini boleh
-- dijalankan berulang tanpa menghasilkan duplikat.
--
-- Dipakai lewat: scripts/local-stack/tools/seed-local-products.ps1
-- ============================================================

-- ── Definisi seri ──────────────────────────────────────────
-- storages/prices/weights sejajar (index sama).
-- sizes hanya dipakai kategori watch, null untuk kategori lain.
DROP TABLE IF EXISTS pg_temp.seed_local_series;

CREATE TEMP TABLE seed_local_series (
  series      text PRIMARY KEY,
  category    text   NOT NULL,
  storages    int[],
  sizes       int[],
  prices      bigint[],
  weights     int[],
  colors      text[] NOT NULL,
  warranties  text[] NOT NULL
);

INSERT INTO seed_local_series (series, category, storages, sizes, prices, weights, colors, warranties) VALUES
  -- iPhone
  ('iPhone 17 Pro',        'iphone',  ARRAY[256,512],        NULL,                     ARRAY[32000000,36000000], ARRAY[206,206],  ARRAY['Cosmic Orange','Deep Blue','Silver'],              ARRAY['resmi_bc','ibox']),
  ('iPhone 16 Pro Max',    'iphone',  ARRAY[256,512],        NULL,                     ARRAY[26500000,29500000], ARRAY[227,232],  ARRAY['Desert Titanium','Natural Titanium','Black Titanium'], ARRAY['resmi_bc','ibox']),
  ('iPhone 16 Pro',        'iphone',  ARRAY[128,256],        NULL,                     ARRAY[23000000,25000000], ARRAY[199,206],  ARRAY['Desert Titanium','Natural Titanium','White Titanium'], ARRAY['ibox','digimap']),
  ('iPhone 16',            'iphone',  ARRAY[128,256],        NULL,                     ARRAY[19000000,21000000], ARRAY[170,174],  ARRAY['Black','White','Teal','Ultramarine'],             ARRAY['blibli']),
  ('iPhone 15 Pro Max',    'iphone',  ARRAY[256,512],        NULL,                     ARRAY[23500000,26000000], ARRAY[221,221],  ARRAY['Natural Titanium','Blue Titanium','White Titanium'], ARRAY['resmi_bc','blibli']),
  ('iPhone 15 Pro',        'iphone',  ARRAY[128,256],        NULL,                     ARRAY[21000000,23000000], ARRAY[187,187],  ARRAY['Natural Titanium','Blue Titanium','Black Titanium'], ARRAY['ibox']),
  ('iPhone 15',            'iphone',  ARRAY[128,256],        NULL,                     ARRAY[17000000,19000000], ARRAY[171,174],  ARRAY['Pink','Yellow','Green','Blue','Black'],           ARRAY['digimap']),
  ('iPhone 14 Pro Max',    'iphone',  ARRAY[256],             NULL,                     ARRAY[21500000],          ARRAY[214],     ARRAY['Deep Purple','Gold','Silver'],                   ARRAY['resmi_bc']),
  ('iPhone 14 Pro',        'iphone',  ARRAY[128,256],        NULL,                     ARRAY[18000000,20000000], ARRAY[188,189],  ARRAY['Deep Purple','Gold','Silver','Space Black'],    ARRAY['ibox']),
  ('iPhone 14',            'iphone',  ARRAY[128,256],        NULL,                     ARRAY[15000000,17000000], ARRAY[172,173],  ARRAY['Midnight','Starlight','Blue','Purple'],            ARRAY['digimap']),
  ('iPhone 13 Pro Max',    'iphone',  ARRAY[256],             NULL,                     ARRAY[18500000],          ARRAY[228],     ARRAY['Graphite','Gold','Silver','Sierra Blue'],       ARRAY['blibli']),
  ('iPhone 13 Pro',        'iphone',  ARRAY[128,256],        NULL,                     ARRAY[16500000,18000000], ARRAY[189,196],  ARRAY['Graphite','Gold','Silver','Sierra Blue'],       ARRAY['resmi_bc']),
  ('iPhone 13 Mini',       'iphone',  ARRAY[128,256],        NULL,                     ARRAY[13000000,14500000], ARRAY[141,148],  ARRAY['Starlight','Midnight','Blue','Pink'],             ARRAY['ibox']),
  ('iPhone 13',            'iphone',  ARRAY[128,256],        NULL,                     ARRAY[13500000,15000000], ARRAY[174,180],  ARRAY['Starlight','Midnight','Blue','Pink','Red'],        ARRAY['digimap']),
  ('iPhone 12 Pro Max',    'iphone',  ARRAY[256],             NULL,                     ARRAY[16500000],          ARRAY[228],     ARRAY['Graphite','Gold','Silver','Pacific Blue'],     ARRAY['resmi_bc']),
  ('iPhone 12 Pro',        'iphone',  ARRAY[128,256],        NULL,                     ARRAY[14000000,15500000], ARRAY[189,196],  ARRAY['Graphite','Gold','Silver','Pacific Blue'],     ARRAY['ibox']),
  ('iPhone 12 Mini',       'iphone',  ARRAY[128,256],        NULL,                     ARRAY[11000000,12500000], ARRAY[135,141],  ARRAY['Black','White','Blue','Green','Red'],            ARRAY['digimap']),
  ('iPhone 12',            'iphone',  ARRAY[64,128,256],     NULL,                     ARRAY[9500000,10500000,12000000], ARRAY[164,171,177], ARRAY['Black','White','Blue','Green','Red'],      ARRAY['blibli']),
  ('iPhone 11',            'iphone',  ARRAY[64,128],         NULL,                     ARRAY[8000000,9000000],   ARRAY[188,194],  ARRAY['Black','White','Purple','Green'],                ARRAY['resmi_bc']),
  ('iPhone Xr',            'iphone',  ARRAY[64,128],         NULL,                     ARRAY[6000000,7000000],   ARRAY[194,194],  ARRAY['Black','White','Blue','Coral'],                  ARRAY['blibli']),
  -- iPad
  ('iPad Air M2',          'ipad',    ARRAY[128,256],        NULL,                     ARRAY[9500000,11000000], ARRAY[460,464],  ARRAY['Blue','Starlight','Purple'],                      ARRAY['blibli']),
  ('iPad Pro 11 M4',       'ipad',    ARRAY[256],             NULL,                     ARRAY[15000000],          ARRAY[446],     ARRAY['Silver','Space Gray'],                           ARRAY['blibli']),
  -- MacBook
  ('MacBook Air M2',       'macbook', ARRAY[256,512],        NULL,                     ARRAY[17499000,20499000], ARRAY[1240,1270], ARRAY['Midnight','Starlight'],                         ARRAY['blibli']),
  ('MacBook Pro 14 M3 Pro','macbook', ARRAY[512],             NULL,                     ARRAY[32999000],          ARRAY[1600],    ARRAY['Space Black','Silver'],                        ARRAY['blibli']),
  -- Watch (ukuran pakai size_mm, storage kosong — jumlah elemen harus sama)
  ('Apple Watch Series 9', 'watch',   ARRAY[NULL::int,NULL::int],       ARRAY[41,45],             ARRAY[5500000,6200000], ARRAY[61,64],    ARRAY['Midnight','Starlight','Silver'],                ARRAY['blibli']),
  ('Apple Watch Ultra 2',  'watch',   ARRAY[NULL::int],            ARRAY[49],                ARRAY[8900000],          ARRAY[61],      ARRAY['Natural Titanium','Black Titanium'],          ARRAY['blibli']),
  -- AirPods
  ('AirPods Pro 2nd Gen',  'airpods', ARRAY[NULL::int],            NULL,                     ARRAY[3799000],           ARRAY[51],      ARRAY['White'],                                       ARRAY['blibli']),
  ('AirPods 3rd Gen',      'airpods', ARRAY[NULL::int],            NULL,                     ARRAY[2499000],           ARRAY[44],      ARRAY['White'],                                       ARRAY['blibli']);

-- ── Baris master yang akan dibuat ──────────────────────────
-- Harga dibedakan per jenis garansi: Bea Cukai sebagai harga acuan,
-- tipe lain digeser sedikit sesuai kelompoknya.
DROP TABLE IF EXISTS pg_temp.seed_master_rows;

CREATE TEMP TABLE seed_master_rows (
  id            uuid PRIMARY KEY,
  category      text NOT NULL,
  series        text NOT NULL,
  storage_gb    int,
  color         text,
  size_mm       int,
  warranty_type text NOT NULL,
  base_price    bigint NOT NULL,
  weight_gram   int
);

INSERT INTO seed_master_rows
WITH expanded AS (
  SELECT
    s.category, s.series, s.warranties,
    c.color AS color,
    u.st AS storage_gb, u.sz AS size_mm, u.pr AS raw_price, u.wg AS weight_gram,
    w.wt AS warranty_type
  FROM seed_local_series s
  CROSS JOIN LATERAL (
    SELECT
      ord,
      s.storages[ord] AS st,
      s.sizes[ord]    AS sz,
      s.prices[ord]   AS pr,
      s.weights[ord]  AS wg
    FROM generate_subscripts(s.storages, 1) AS ord
  ) u
  CROSS JOIN LATERAL unnest(s.colors) AS c(color)
  CROSS JOIN LATERAL unnest(s.warranties) AS w(wt)
)
SELECT
  md5('mp|' || series || '|' || COALESCE(storage_gb::text, '-') || '|' ||
      COALESCE(size_mm::text, '-') || '|' || COALESCE(color, '-') || '|' || warranty_type)::uuid,
  category, series, storage_gb, color, size_mm, warranty_type,
  (
    round(
      raw_price *
      CASE warranty_type
        WHEN 'resmi_bc'  THEN 1.00
        WHEN 'ibox'      THEN 1.03
        WHEN 'digimap'   THEN 1.02
        WHEN 'blibli'    THEN 1.00
        ELSE 1.00
      END / 1000.0
    ) * 1000
  )::bigint,
  weight_gram
FROM expanded;

-- ── Bersihkan duplikat aksesori ────────────────────────────
-- Dua migrasi berbeda men-seed 3 aksesori yang sama: 20260405022117
-- (master_products tak punya constraint unik, jadi ON CONFLICT DO
-- NOTHING tetap menyisipkan) dan 20260405200000 (uuid tetap).
-- Akibatnya tiap aksesori muncul 2× di Master Produk, dan bonus_items
-- tiap nama muncul 2×.
--
-- Yang dipertahankan: satu bonus_items per nama (yang punya icon dan
-- master_product_id) dan satu master_products per seri aksesori (yang
-- punya warranty_type). Relasi FK disetel ulang dulu sebelum duplikat
-- dihapus.
WITH accessory_keepers AS (
  SELECT DISTINCT ON (series) id, series
  FROM public.master_products
  WHERE category = 'accessory'
  ORDER BY series, (warranty_type IS NOT NULL) DESC, created_at ASC, id
)
UPDATE public.bonus_items b
SET master_product_id = k.id
FROM accessory_keepers k
WHERE b.master_product_id IS NOT NULL
  AND b.master_product_id <> k.id
  AND b.master_product_id IN (
    SELECT mp.id FROM public.master_products mp
    WHERE mp.category = 'accessory' AND mp.series = k.series
  );

DELETE FROM public.bonus_items b
WHERE b.id IN (
  SELECT id FROM (
    SELECT id,
           row_number() OVER (
             PARTITION BY name
             ORDER BY (icon IS NOT NULL) DESC,
                      (master_product_id IS NOT NULL) DESC,
                      created_at DESC, id
           ) AS rn
    FROM public.bonus_items
  ) t WHERE rn > 1
);

-- Aksesori yang masih dipakai tabel lain (FK) tidak dihapus.
DELETE FROM public.master_products mp
WHERE mp.category = 'accessory'
  AND mp.id IN (
    SELECT id FROM (
      SELECT id,
             row_number() OVER (
               PARTITION BY series
               ORDER BY (warranty_type IS NOT NULL) DESC, created_at ASC, id
             ) AS rn
      FROM public.master_products
      WHERE category = 'accessory'
    ) t WHERE rn > 1
  )
  AND NOT EXISTS (SELECT 1 FROM public.accessory_stock_ledger l WHERE l.master_product_id = mp.id)
  AND NOT EXISTS (SELECT 1 FROM public.bonus_rules r WHERE r.master_product_id = mp.id)
  AND NOT EXISTS (SELECT 1 FROM public.stock_units s WHERE s.product_id = mp.id)
  AND NOT EXISTS (SELECT 1 FROM public.catalog_products c WHERE c.product_id = mp.id)
  AND NOT EXISTS (SELECT 1 FROM public.opname_snapshot_items o WHERE o.product_id = mp.id)
  AND NOT EXISTS (SELECT 1 FROM public.transaction_items t WHERE t.accessory_id = mp.id);

-- ── Master produk ──────────────────────────────────────────
INSERT INTO master_products (
  id, category, series, storage_gb, color, size_mm,
  warranty_type, base_price, weight_gram, is_active, deleted_at, created_at, updated_at
)
SELECT
  id, category::public.product_category, series, storage_gb, color, size_mm,
  warranty_type::public.warranty_type, base_price, weight_gram, true, NULL, now(), now()
FROM seed_master_rows
ON CONFLICT (id) DO UPDATE SET
  category      = EXCLUDED.category,
  series        = EXCLUDED.series,
  storage_gb    = EXCLUDED.storage_gb,
  color         = EXCLUDED.color,
  size_mm       = EXCLUDED.size_mm,
  warranty_type = EXCLUDED.warranty_type,
  base_price    = EXCLUDED.base_price,
  weight_gram   = EXCLUDED.weight_gram,
  is_active     = true,
  deleted_at    = NULL,
  updated_at    = now();

-- ── Bersihkan produk kembar (kecuali aksesori) ──────────────────
-- Id master produk dihitung dari
--   md5('mp|series|storage|size|color|warranty')
-- Begitu warranty_type sebuah baris berubah (mis. migrasi garansi
-- resmi -> blibli), id baris itu tidak lagi cocok dengan formula seed.
-- Upsert di atas lalu menyisipkan baris BARU dan baris lama tertinggal
-- sebagai kembar.
--
-- Yang dipertahankan: baris dengan id kanonik seed. Relasi yang masih
-- menunjuk baris kembar lama diarahkan ke baris itu dulu, baru baris
-- lamanya dihapus. Aksesori ditangani sendiri di bagian sebelumnya
-- (kunci kembarnya 'series', bukan warna/ukuran).

DO $$
DECLARE
  v_grp    record;
  v_keeper uuid;
  v_stale  uuid;
BEGIN
  FOR v_grp IN
    SELECT category, series, storage_gb, size_mm, color, warranty_type
    FROM public.master_products
    WHERE category <> 'accessory'
    GROUP BY 1, 2, 3, 4, 5, 6
    HAVING count(*) > 1
  LOOP
    SELECT id INTO v_keeper
    FROM public.master_products
    WHERE category = v_grp.category
      AND series = v_grp.series
      AND storage_gb    IS NOT DISTINCT FROM v_grp.storage_gb
      AND size_mm       IS NOT DISTINCT FROM v_grp.size_mm
      AND color         IS NOT DISTINCT FROM v_grp.color
      AND warranty_type = v_grp.warranty_type
      AND id = md5('mp|' || series || '|' || COALESCE(storage_gb::text, '-') || '|' ||
                   COALESCE(size_mm::text, '-') || '|' || COALESCE(color, '-') || '|' ||
                   warranty_type::text)::uuid
    LIMIT 1;

    IF v_keeper IS NULL THEN
      SELECT id INTO v_keeper
      FROM public.master_products
      WHERE category = v_grp.category
        AND series = v_grp.series
        AND storage_gb    IS NOT DISTINCT FROM v_grp.storage_gb
        AND size_mm       IS NOT DISTINCT FROM v_grp.size_mm
        AND color         IS NOT DISTINCT FROM v_grp.color
        AND warranty_type = v_grp.warranty_type
      ORDER BY created_at ASC, id ASC
      LIMIT 1;
    END IF;

    FOR v_stale IN
      SELECT id FROM public.master_products
      WHERE category = v_grp.category
        AND series = v_grp.series
        AND storage_gb    IS NOT DISTINCT FROM v_grp.storage_gb
        AND size_mm       IS NOT DISTINCT FROM v_grp.size_mm
        AND color         IS NOT DISTINCT FROM v_grp.color
        AND warranty_type = v_grp.warranty_type
        AND id <> v_keeper
    LOOP
      UPDATE public.stock_units         SET product_id = v_keeper        WHERE product_id = v_stale;
      UPDATE public.catalog_products    SET product_id = v_keeper        WHERE product_id = v_stale;
      UPDATE public.bonus_items         SET master_product_id = v_keeper WHERE master_product_id = v_stale;
      UPDATE public.bonus_rules         SET master_product_id = v_keeper WHERE master_product_id = v_stale;
      UPDATE public.opname_snapshot_items SET product_id = v_keeper      WHERE product_id = v_stale;
      UPDATE public.transaction_items   SET accessory_id = v_keeper      WHERE accessory_id = v_stale;
      DELETE FROM public.master_products WHERE id = v_stale;
    END LOOP;
  END LOOP;
END $$;

-- ── Katalog ────────────────────────────────────────────────
-- Satu entri per (seri + kelompok garansi), format sama seperti yang
-- dihasilkan form Katalog: "<seri> <128GB/256GB> <KELOMPOK> FULLSET".
-- Kelompok garansi mengikuti pemetaan di frontend (getWarrantyGroup).
WITH grouped AS (
  SELECT
    r.series,
    r.category,
    CASE r.warranty_type
      WHEN 'resmi_bc'  THEN 'RESMI BEACUKAI'
      WHEN 'ibox'      THEN 'RESMI INDONESIA'
      WHEN 'digimap'   THEN 'RESMI INDONESIA'
      WHEN 'blibli'    THEN 'RESMI INDONESIA'
    END AS warranty_group,
    CASE r.warranty_type
      WHEN 'resmi_bc'  THEN 'resmi_bc'
      WHEN 'ibox'      THEN 'resmi_indonesia'
      WHEN 'digimap'   THEN 'resmi_indonesia'
      WHEN 'blibli'    THEN 'resmi_indonesia'
    END AS warranty_category,
    (array_agg(r.id ORDER BY r.storage_gb NULLS LAST, r.size_mm NULLS LAST, r.color, r.warranty_type))[1] AS representative_id
  FROM seed_master_rows r
  GROUP BY r.series, r.category,
    CASE r.warranty_type
      WHEN 'resmi_bc'  THEN 'RESMI BEACUKAI'
      WHEN 'ibox'      THEN 'RESMI INDONESIA'
      WHEN 'digimap'   THEN 'RESMI INDONESIA'
      WHEN 'blibli'    THEN 'RESMI INDONESIA'
    END,
    CASE r.warranty_type
      WHEN 'resmi_bc'  THEN 'resmi_bc'
      WHEN 'ibox'      THEN 'resmi_indonesia'
      WHEN 'digimap'   THEN 'resmi_indonesia'
      WHEN 'blibli'    THEN 'resmi_indonesia'
    END
), priced AS (
  SELECT
    g.*,
    COALESCE(
      (
        SELECT string_agg(v::text || 'GB', '/' ORDER BY v)
        FROM (
          SELECT DISTINCT unnest(st.storages) AS v
          FROM seed_local_series st
          WHERE st.series = g.series AND st.storages IS NOT NULL
        ) q
        WHERE v IS NOT NULL
      ),
      (
        SELECT string_agg(DISTINCT z::text, '/' ORDER BY z::text)
        FROM seed_local_series st
        CROSS JOIN LATERAL unnest(st.sizes) AS z(size_mm)
        WHERE st.series = g.series
      )
    ) AS storage_text
  FROM grouped g
)
INSERT INTO catalog_products (
  id, product_id, display_name, slug, description,
  catalog_series, catalog_warranty_type, warranty_category,
  catalog_status, publish_to_web, highlight_product, free_shipping,
  rating_score, spec_warranty_duration, created_at, updated_at
)
SELECT
  md5('cat|' || series || '|' || warranty_group)::uuid,
  representative_id,
  trim(series || ' ' || COALESCE(storage_text, '') || ' ' || warranty_group || ' FULLSET'),
  lower(regexp_replace(series || ' ' || warranty_group, '[^a-zA-Z0-9]+', '-', 'g')),
  series || ' ' || warranty_group || ' — unit tersedia di Eastern Park.',
  series,
  warranty_group,
  warranty_category,
  'published',
  true,
  false,
  false,
  4.80,
  '1 Tahun',
  now(),
  now()
FROM priced
ON CONFLICT (id) DO UPDATE SET
  product_id            = EXCLUDED.product_id,
  display_name          = EXCLUDED.display_name,
  slug                  = EXCLUDED.slug,
  description           = EXCLUDED.description,
  catalog_series        = EXCLUDED.catalog_series,
  catalog_warranty_type = EXCLUDED.catalog_warranty_type,
  warranty_category     = EXCLUDED.warranty_category,
  catalog_status        = 'published',
  publish_to_web        = true,
  updated_at            = now();

-- ── Unit stok ─────────────────────────────────────────────
-- Satu unit per master produk (kategori unit-tracked pakai IMEI /
-- serial), supaya kolom "Unit" di Master Produk tidak nol semua.
WITH numbered AS (
  SELECT
    r.*,
    row_number() OVER (ORDER BY r.series, r.storage_gb NULLS LAST, r.size_mm NULLS LAST, r.color, r.warranty_type) AS rn
  FROM seed_master_rows r
)
INSERT INTO stock_units (
  id, product_id, imei, serial_number, qty_available,
  cost_price_per_unit, condition_status, minus_severity, minus_description,
  selling_price, cost_price,
  stock_status, status_changed_at, received_at, supplier, notes,
  branch_id, created_at, updated_at
)
SELECT
  md5('su|' || id::text)::uuid,
  id,
  CASE WHEN category = 'iphone' THEN '352099' || lpad(rn::text, 9, '0') ELSE NULL END,
  CASE WHEN category IN ('ipad','macbook','watch','airpods')
       THEN 'SN' || upper(substr(md5(id::text), 1, 10)) ELSE NULL END,
  NULL,
  round(base_price * 0.94)::bigint,
  CASE WHEN rn % 7 = 0 THEN 'minus' ELSE 'no_minus' END::public.condition_status,
  CASE WHEN rn % 7 = 0 THEN 'minor' ELSE NULL END::public.minus_severity,
  CASE WHEN rn % 7 = 0 THEN 'Minor, goresan halus di bodi' ELSE NULL END,
  round(base_price * 1.05)::bigint,
  round(base_price * 0.94)::bigint,
  'available',
  now(),
  CURRENT_DATE,
  'Supplier Utama Jakarta',
  NULL,
  'f9c66fcb-841f-4966-9afb-5fdbb1513d27',
  now(),
  now()
FROM numbered
ON CONFLICT (id) DO UPDATE SET
  product_id       = EXCLUDED.product_id,
  imei             = EXCLUDED.imei,
  serial_number    = EXCLUDED.serial_number,
  condition_status = EXCLUDED.condition_status,
  selling_price    = EXCLUDED.selling_price,
  cost_price       = EXCLUDED.cost_price,
  stock_status     = EXCLUDED.stock_status,
  updated_at       = now();

-- ── Ringkasan ─────────────────────────────────────────────
DO $$
DECLARE
  mp int; cp int; su int;
BEGIN
  SELECT count(*) INTO mp FROM master_products;
  SELECT count(*) INTO cp FROM catalog_products;
  SELECT count(*) INTO su FROM stock_units;
  RAISE NOTICE 'seed produk lokal: master_products=%, catalog_products=%, stock_units=%', mp, cp, su;
END $$;
