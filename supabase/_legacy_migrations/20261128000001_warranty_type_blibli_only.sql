-- ============================================================
-- IVALORA — tipe garansi: buang 'inter' & 'whitelist', 'resmi' → 'blibli'
--
-- Alasan bisnis:
-- - Data asli (sheet "iphone" pada "Database stok utama-3.xlsx", 864 baris)
--   tidak punya satu pun unit bergaransi Internasional. Tipe 'inter'
--   (34 master produk + 34 unit) lahir dari seeder lokal, bukan
--   inventory nyata → dibuang, bukan hanya disembunyikan.
-- - Label "Resmi Apple Indonesia" (key 'resmi') dihapus. Sumber resmi
--   di grup Resmi Indonesia adalah iBox, Digimap, dan Blibli.
-- - 'whitelist' dihapus total.
--
-- Idempoten: boleh dijalankan berulang.
-- ============================================================

-- 1. Ganti nama nilai enum 'resmi' → 'blibli' (60 master produk tetap ada).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
    WHERE t.typname = 'warranty_type' AND e.enumlabel = 'resmi'
  ) THEN
    ALTER TYPE public.warranty_type RENAME VALUE 'resmi' TO 'blibli';
  END IF;
END $$;

-- 2. Buang produk 'inter' & 'whitelist' beserta child-nya.
--    Urutan penting: child ber-FK NO ACTION (catalog_products,
--    opname_snapshot_items) dan RESTRICT (accessory_stock_ledger) harus
--    dihapus lebih dulu, sisanya mengikuti (CASCADE / SET NULL).
DELETE FROM public.sale_campaign_items
WHERE catalog_product_id IN (
  SELECT cp.id FROM public.catalog_products cp
  JOIN public.master_products mp ON mp.id = cp.product_id
  WHERE mp.warranty_type IN ('inter', 'whitelist')
);

DELETE FROM public.opname_snapshot_items
WHERE product_id IN (
  SELECT id FROM public.master_products WHERE warranty_type IN ('inter', 'whitelist')
);

DELETE FROM public.catalog_products
WHERE product_id IN (
  SELECT id FROM public.master_products WHERE warranty_type IN ('inter', 'whitelist')
);

DELETE FROM public.accessory_stock_ledger
WHERE master_product_id IN (
  SELECT id FROM public.master_products WHERE warranty_type IN ('inter', 'whitelist')
);

DELETE FROM public.master_products
WHERE warranty_type IN ('inter', 'whitelist');

-- 3. Artikel katalog sisa yang kategorinya 'inter'/'whitelist' tapi produknya
--    sudah tidak ada → dibersihkan agar tidak menggantung.
UPDATE public.catalog_products
SET warranty_category = NULL
WHERE warranty_category IN ('inter', 'whitelist')
  AND (product_id IS NULL OR product_id NOT IN (SELECT id FROM public.master_products));

DELETE FROM public.sale_campaign_items
WHERE catalog_product_id IN (
  SELECT id FROM public.catalog_products WHERE warranty_category IN ('inter', 'whitelist')
);

DELETE FROM public.catalog_products
WHERE warranty_category IN ('inter', 'whitelist');

-- 4. Buang nilai enum 'inter' & 'whitelist'.
--    PostgreSQL tidak mengimplementasikan "ALTER TYPE ... DROP VALUE"
--    (hanya ADD VALUE dan RENAME VALUE). Satu-satunya cara adalah
--    membuat ulang tipenya. master_products.warranty_type adalah satu-
--   -satunya kolom yang memakai tipe ini, jadi aman.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
    WHERE t.typname = 'warranty_type'
      AND e.enumlabel IN ('inter', 'whitelist')
  ) THEN
    CREATE TYPE public.warranty_type_new AS ENUM (
      'resmi_bc', 'ibox', 'digimap', 'blibli'
    );

    ALTER TABLE public.master_products
      ALTER COLUMN warranty_type TYPE public.warranty_type_new
      USING warranty_type::text::public.warranty_type_new;

    DROP TYPE public.warranty_type;
    ALTER TYPE public.warranty_type_new RENAME TO warranty_type;
  END IF;
END $$;

-- 5. Label garansi (dipakai dropdown "Tipe" di Master Produk & form produk).
--    'resmi' → 'blibli', buang 'inter' & 'whitelist', rapatkan sort_order.
UPDATE public.warranty_labels
SET key = 'blibli', label = 'Resmi Indonesia (Blibli)', sort_order = 4
WHERE key = 'resmi';

UPDATE public.warranty_labels SET sort_order = 3 WHERE key = 'digimap';

DELETE FROM public.warranty_labels WHERE key IN ('inter', 'whitelist');
