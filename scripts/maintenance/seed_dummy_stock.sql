-- ============================================================
-- IVALORA — Dummy Stock Data (5 item)
-- Dev DB: mreqldvlkkedcgyxcaon
-- Branch: Eastern Park (f9c66fcb-841f-4966-9afb-5fdbb1513d27)
-- ============================================================

-- ── 1. MASTER PRODUCTS ──────────────────────────────────────
INSERT INTO public.master_products (
  id, category, series, storage_gb, color, size_mm,
  warranty_type, base_price, is_active, weight_gram,
  deleted_at, created_at, updated_at
) VALUES
  -- iPhone 16 Pro Max 256GB Natural Titanium iBox
  (
    'aa000001-0000-0000-0000-000000000001',
    'iphone', 'iPhone 16 Pro Max', 256, 'Natural Titanium', null,
    'ibox', 21999000, true, 227,
    null, now(), now()
  ),
  -- iPhone 15 128GB Black Inter
  (
    'aa000001-0000-0000-0000-000000000002',
    'iphone', 'iPhone 15', 128, 'Black', null,
    'inter', 10999000, true, 171,
    null, now(), now()
  ),
  -- MacBook Air M2 256GB Midnight
  (
    'aa000001-0000-0000-0000-000000000003',
    'macbook', 'MacBook Air M2', 256, 'Midnight', null,
    'resmi', 17499000, true, 1240,
    null, now(), now()
  ),
  -- AirPods Pro (2nd gen)
  (
    'aa000001-0000-0000-0000-000000000004',
    'airpods', 'AirPods Pro (2nd Gen)', null, null, null,
    'resmi', 3799000, true, 51,
    null, now(), now()
  ),
  -- Aksesoris: Case iPhone 16 Series
  (
    'aa000001-0000-0000-0000-000000000005',
    'accessory', 'Case iPhone 16 Series', null, null, null,
    null, 150000, true, 40,
    null, now(), now()
  )
ON CONFLICT (id) DO UPDATE SET
  series        = EXCLUDED.series,
  storage_gb    = EXCLUDED.storage_gb,
  color         = EXCLUDED.color,
  warranty_type = EXCLUDED.warranty_type,
  base_price    = EXCLUDED.base_price,
  updated_at    = now();

-- ── 2. STOCK UNITS ──────────────────────────────────────────
INSERT INTO public.stock_units (
  id, product_id,
  imei, serial_number, qty_available, cost_price_per_unit,
  condition_status, minus_severity, minus_description,
  selling_price, cost_price,
  stock_status, sold_channel, sold_reference_id,
  reserved_at, sold_at, status_changed_at,
  received_at, estimated_arrival_at,
  supplier, supplier_id, batch_code, notes,
  branch_id, created_at, updated_at
) VALUES
  -- Unit 1: iPhone 16 Pro Max — No Minus, Available
  (
    'bb000002-0000-0000-0000-000000000001',
    'aa000001-0000-0000-0000-000000000001',
    '354321012345678', null, null, null,
    'no_minus', null, null,
    22500000, 20800000,
    'available', null, null,
    null, null, now(),
    now(), null,
    'Supplier Utama Jakarta', null, null, null,
    'f9c66fcb-841f-4966-9afb-5fdbb1513d27', now(), now()
  ),
  -- Unit 2: iPhone 15 — Minus Minor (baret layar), Available
  (
    'bb000002-0000-0000-0000-000000000002',
    'aa000001-0000-0000-0000-000000000002',
    '354321098765432', null, null, null,
    'minus', 'minor', 'Baret halus pada layar bagian kanan bawah',
    10200000, 9500000,
    'available', null, null,
    null, null, now(),
    now(), null,
    'Supplier Utama Jakarta', null, null, null,
    'f9c66fcb-841f-4966-9afb-5fdbb1513d27', now(), now()
  ),
  -- Unit 3: MacBook Air M2 — No Minus, Available
  (
    'bb000002-0000-0000-0000-000000000003',
    'aa000001-0000-0000-0000-000000000003',
    null, 'C02XG2JHQ6L1', null, null,
    'no_minus', null, null,
    17999000, 16500000,
    'available', null, null,
    null, null, now(),
    now(), null,
    'Distributor Resmi Apple', null, null, null,
    'f9c66fcb-841f-4966-9afb-5fdbb1513d27', now(), now()
  ),
  -- Unit 4: AirPods Pro — No Minus, Coming Soon (belum tiba)
  (
    'bb000002-0000-0000-0000-000000000004',
    'aa000001-0000-0000-0000-000000000004',
    null, 'H7F4K9M2N1P3', null, null,
    'no_minus', null, null,
    3999000, 3500000,
    'coming_soon', null, null,
    null, null, now(),
    now(), (now() + interval '3 days'),
    'Supplier Utama Jakarta', null, null, 'ETA 3 hari lagi',
    'f9c66fcb-841f-4966-9afb-5fdbb1513d27', now(), now()
  ),
  -- Unit 5: Case iPhone 16 — Aksesoris Qty-Tracked, stok 15 pcs
  (
    'bb000002-0000-0000-0000-000000000005',
    'aa000001-0000-0000-0000-000000000005',
    null, null, 15, 95000,
    'no_minus', null, null,
    150000, null,
    'available', null, null,
    null, null, now(),
    now(), null,
    'Toko Aksesoris Lokal', null, null, 'Clear case + frosted case mix',
    'f9c66fcb-841f-4966-9afb-5fdbb1513d27', now(), now()
  )
ON CONFLICT (id) DO UPDATE SET
  stock_status  = EXCLUDED.stock_status,
  selling_price = EXCLUDED.selling_price,
  updated_at    = now();
