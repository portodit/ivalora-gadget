-- ============================================================
-- IVALORA — patch skema untuk stack lokal
--
-- Aplikasi memakai beberapa kolom yang TIDAK ada di hasil migrasi repo
-- (v-gap antara types.ts / migrasi dan kode frontend):
--
--   warranty_labels.sort_order, warranty_labels.description
--     → MasterProdukPage mengurutkan label dengan sort_order, dan
--       WarrantyLabelModal menyimpan description + sort_order.
--       Tanpa keduanya, query label error dan halaman jatuh ke label
--       statis ("Resmi BC", "Resmi iBox", ...) sehingga kelompok
--       "Resmi Bea Cukai" / "Resmi Indonesia" tidak terlihat.
--
--   catalog_products.* (publish_to_pos, publish_to_marketplace, ...)
--     → KatalogPage & KatalogFormPage memakai kolom ini. Kalau tidak
--       ada, select katalog error dan daftar katalog kosong.
--
-- Semua idempoten (IF NOT EXISTS) dan hanya menambah kolom, tidak
-- menghapus data.
-- ============================================================

-- ── warranty_labels ────────────────────────────────────────
ALTER TABLE public.warranty_labels
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

-- Urutan label sesuai urutan default di form tambah produk:
-- Bea Cukai → iBox → Inter → Whitelist → Digimap → Resmi Apple.
UPDATE public.warranty_labels
SET sort_order = v.ord
FROM (VALUES
  ('resmi_bc',   1),
  ('ibox',       2),
  ('inter',      3),
  ('whitelist',  4),
  ('digimap',    5),
  ('resmi',      6)
) AS v(key, ord)
WHERE warranty_labels.key = v.key
  AND warranty_labels.sort_order = 0;

-- ── catalog_products ───────────────────────────────────────
ALTER TABLE public.catalog_products
  ADD COLUMN IF NOT EXISTS short_description TEXT,
  ADD COLUMN IF NOT EXISTS full_description TEXT,
  ADD COLUMN IF NOT EXISTS gallery_urls JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS publish_to_pos BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS publish_to_marketplace BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS price_strategy TEXT NOT NULL DEFAULT 'min_price',
  ADD COLUMN IF NOT EXISTS show_condition_breakdown BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tokopedia_url TEXT,
  ADD COLUMN IF NOT EXISTS shopee_url TEXT,
  ADD COLUMN IF NOT EXISTS bonus_items JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS shipping_discount_type TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS shipping_discount_value NUMERIC,
  ADD COLUMN IF NOT EXISTS discount_active BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS discount_type TEXT,
  ADD COLUMN IF NOT EXISTS discount_value NUMERIC,
  ADD COLUMN IF NOT EXISTS discount_start_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS discount_end_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS flash_sale_discount_type TEXT,
  ADD COLUMN IF NOT EXISTS flash_sale_discount_value NUMERIC,
  ADD COLUMN IF NOT EXISTS spec_condition TEXT,
  ADD COLUMN IF NOT EXISTS spec_brand TEXT,
  ADD COLUMN IF NOT EXISTS spec_screen_protector_type TEXT,
  ADD COLUMN IF NOT EXISTS spec_case_type TEXT,
  ADD COLUMN IF NOT EXISTS spec_custom_product TEXT,
  ADD COLUMN IF NOT EXISTS spec_built_in_battery TEXT,
  ADD COLUMN IF NOT EXISTS spec_condition_detail TEXT,
  ADD COLUMN IF NOT EXISTS spec_cable_type TEXT,
  ADD COLUMN IF NOT EXISTS spec_phone_model TEXT,
  ADD COLUMN IF NOT EXISTS spec_postel_cert TEXT,
  ADD COLUMN IF NOT EXISTS spec_shipped_from TEXT,
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id),
  ADD COLUMN IF NOT EXISTS created_by UUID,
  ADD COLUMN IF NOT EXISTS updated_by UUID;

DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'warranty_labels'
    AND column_name IN ('sort_order', 'description');
  RAISE NOTICE 'patch skema lokal: warranty_labels punya %/2 kolom tambahan', n;
END $$;
