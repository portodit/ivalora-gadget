-- Master harga produk: sumber baris + harga boleh kosong.
--
-- 1. Kolom `source` menandai asal baris:
--    'excel'  -> dari sheet 'Harga Ambil' (harga flyer, dasar estimasi trade-in)
--    'master' -> dibuat otomatis dari item Master Produk kategori iPhone
-- 2. `harga_jual` boleh NULL: item master yang baru ditambahkan belum punya harga,
--    admin mengisinya di halaman Harga Produk.

ALTER TABLE public.trade_in_price_master
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'excel';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'trade_in_price_master_source_check'
  ) THEN
    ALTER TABLE public.trade_in_price_master
      ADD CONSTRAINT trade_in_price_master_source_check CHECK (source IN ('excel','master'));
  END IF;
END $$;

ALTER TABLE public.trade_in_price_master
  ALTER COLUMN harga_jual DROP NOT NULL;

-- Backfill: baris dari Master Produk kategori iPhone yang belum ada di tabel harga.
-- Tipe harga mengikuti kelompok garansi: resmi_bc -> 'bc', sisanya -> 'ibox'.
--
-- Pencocokan seri mengabaikan spasi dan huruf besar-kecil ('iPhone Xr' = 'iPhone XR'),
-- dan memakai penulisan kanonik dari tabel harga bila seri tersebut sudah ada.
WITH mp AS (
  SELECT
    series,
    CASE WHEN storage_gb >= 1024
         THEN (storage_gb / 1024)::text || ' TB'
         ELSE storage_gb::text || ' GB' END AS storage,
    CASE WHEN warranty_type = 'resmi_bc' THEN 'bc' ELSE 'ibox' END AS tipe,
    MAX(base_price) AS harga_jual
  FROM public.master_products
  WHERE category = 'iphone'
    AND deleted_at IS NULL
    AND storage_gb IS NOT NULL
    AND base_price IS NOT NULL
    AND warranty_type IN ('resmi_bc','ibox','digimap','blibli')
  GROUP BY 1, 2, 3
),
canonical AS (
  SELECT
    m.*,
    COALESCE(
      (SELECT t.seri FROM public.trade_in_price_master t
        WHERE lower(regexp_replace(t.seri, '\s', '', 'g')) = lower(regexp_replace(m.series, '\s', '', 'g'))
        LIMIT 1),
      m.series
    ) AS seri_kanonik
  FROM mp m
)
INSERT INTO public.trade_in_price_master (seri, storage, tipe, harga_jual, source)
SELECT c.seri_kanonik, c.storage, c.tipe, c.harga_jual, 'master'
FROM canonical c
WHERE NOT EXISTS (
  SELECT 1 FROM public.trade_in_price_master t
  WHERE lower(regexp_replace(t.seri, '\s', '', 'g')) = lower(regexp_replace(c.seri_kanonik, '\s', '', 'g'))
    AND t.storage = c.storage
    AND t.tipe = c.tipe
)
ON CONFLICT (seri, storage, tipe) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_trade_in_price_master_source ON public.trade_in_price_master (source);
