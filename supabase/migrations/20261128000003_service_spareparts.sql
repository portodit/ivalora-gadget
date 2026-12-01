-- ============================================================
-- IVALORA — tabel sparepart & jasa (sheet "ServiceSparepart")
--
-- Terpisah dari master_products: sparepart bukan barang dagangan
-- utama, tidak punya IMEI/serial, dan tidak ikut alur bonus/POS
-- aksesoris. Yang dicatat: jenis barang/jasa, seri iPhone, grade,
-- stok, dan harga jual.
--
-- Grade punya arti bisnis (lihat tabel service_sparepart_grades):
-- Standard, Premium, 1:1 Original, Original (Used), Original (Genuine).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.service_spareparts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jenis           TEXT NOT NULL,
  series          TEXT NOT NULL,
  grade           TEXT NOT NULL,
  stock_total     INTEGER NOT NULL DEFAULT 0,
  harga_jual      BIGINT,
  tgl_update_stok DATE NOT NULL DEFAULT CURRENT_DATE,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT service_spareparts_jenis_series_grade_key
    UNIQUE (jenis, series, grade),
  CONSTRAINT service_spareparts_stock_total_check CHECK (stock_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_service_spareparts_jenis ON public.service_spareparts(jenis);
CREATE INDEX IF NOT EXISTS idx_service_spareparts_series ON public.service_spareparts(series);
CREATE INDEX IF NOT EXISTS idx_service_spareparts_grade ON public.service_spareparts(grade);

COMMENT ON TABLE public.service_spareparts IS
  'Sparepart & jasa perbaikan (LCD, baterai, kamera, backglass). Terpisah dari master_products.';
COMMENT ON COLUMN public.service_spareparts.jenis IS
  'Jenis barang/jasa: LCD, Baterai, Kamera Belakang, Backglass, Kamera Depan, Cuci Jamur Kamera.';
COMMENT ON COLUMN public.service_spareparts.grade IS
  'Standard | Premium | 1:1 Original | Original (Used) | Original (Genuine)';

-- ── Legenda grade ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.service_sparepart_grades (
  grade       TEXT PRIMARY KEY,
  description TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

INSERT INTO public.service_sparepart_grades (grade, description, sort_order) VALUES
  ('Standard', 'Performa standard, LCD sentuhan berfungsi, kecerahan normal, panel IPS (non OLED). Untuk baterai: performa aftermarket non ori.', 1),
  ('Premium', 'Performa premium, LCD sentuhan lebih responsif, kecerahan lebih jernih, panel IPS (non OLED). Umumnya hanya ada di seri 12 ke bawah.', 2),
  ('1:1 Original', 'Performa setara ori, LCD sentuhan sangat responsif 120Hz untuk seri 14 Pro ke atas, kecerahan jernih dan tajam mode gelap, panel OLED, bezel simetris. Notifikasi perbaikan belum resmi Apple.', 3),
  ('Original (Used)', 'Performa ori, panel OLED, bezel simetris, notifikasi perbaikan resmi Apple (used). Untuk baterai: chip copotan ori namun cell baru.', 4),
  ('Original (Genuine)', 'Khusus baterai: chip baru ori yang belum pernah dikonfigurasi, status genuine/asli. Berbeda dari Original (Used) yang chip-nya sudah dipakai.', 5)
ON CONFLICT (grade) DO UPDATE
  SET description = EXCLUDED.description,
      sort_order  = EXCLUDED.sort_order;

-- ── updated_at otomatis ───────────────────────────────────────
DROP TRIGGER IF EXISTS update_service_spareparts_updated_at ON public.service_spareparts;
CREATE TRIGGER update_service_spareparts_updated_at
  BEFORE UPDATE ON public.service_spareparts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── RLS ───────────────────────────────────────────────────────
-- Sama seperti master_products: data internal, hanya user login
-- (stok sparepart & harga jasa tidak terbuka untuk umum).
ALTER TABLE public.service_spareparts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_sparepart_grades ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view service_spareparts" ON public.service_spareparts;
DROP POLICY IF EXISTS "Auth read service_spareparts" ON public.service_spareparts;
CREATE POLICY "Auth read service_spareparts"
  ON public.service_spareparts FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "Auth insert service_spareparts" ON public.service_spareparts;
CREATE POLICY "Auth insert service_spareparts"
  ON public.service_spareparts FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Auth update service_spareparts" ON public.service_spareparts;
CREATE POLICY "Auth update service_spareparts"
  ON public.service_spareparts FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Auth delete service_spareparts" ON public.service_spareparts;
CREATE POLICY "Auth delete service_spareparts"
  ON public.service_spareparts FOR DELETE
  TO authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can view service_sparepart_grades" ON public.service_sparepart_grades;
DROP POLICY IF EXISTS "Auth manage service_sparepart_grades" ON public.service_sparepart_grades;
CREATE POLICY "Auth manage service_sparepart_grades"
  ON public.service_sparepart_grades FOR ALL
  TO authenticated USING (true) WITH CHECK (true);
