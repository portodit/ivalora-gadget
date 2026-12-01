-- ============================================================
-- IVALORA — QC (Quality Control) untuk unit stok
--
-- Alur baru "Tambah Stok": langkah 1 isi data unit, langkah 2
-- periksa QC tiap unit. Hasil QC yang menentukan kondisi unit
-- (No Minus / Minus) — user tidak menandainya manual lagi.
--
-- Yang disimpan di sini:
--   - results        : JSONB {"k":0,"f":[0,2],"bat":87}
--                       kunci = id butir QC (lihat src/lib/admin/produk/qc-checklist.ts)
--                       nilai = indeks opsi yang dipilih (array = multi-select)
--   - battery_health : persentase kesehatan baterai (wajib diisi saat QC)
--                       TIDAK menentukan minus/no-minus, hanya dicatat untuk
--                       acuan garansi baterai.
--   - notes          : catatan hasil pemeriksaan
--   - finding_count  : jumlah temuan (butir yang terisi selain "Normal")
--
-- Kondisi & tingkat minus tetap disimpan di stock_units
-- (condition_status / minus_severity / minus_description) supaya query
-- daftar stok, POS, dan filter minus tidak berubah.
--
-- Idempoten: boleh dijalankan berulang.
-- ============================================================

-- ── 1. Tabel hasil QC per unit ──────────────────────────────
CREATE TABLE IF NOT EXISTS public.stock_unit_qc (
  stock_unit_id   UUID PRIMARY KEY REFERENCES public.stock_units(id) ON DELETE CASCADE,
  results         JSONB   NOT NULL DEFAULT '{}'::jsonb,
  battery_health  SMALLINT,
  notes           TEXT,
  finding_count   INTEGER NOT NULL DEFAULT 0,
  checked_by      UUID,
  checked_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stock_unit_qc_battery_health_check
    CHECK (battery_health IS NULL OR battery_health BETWEEN 1 AND 100),
  CONSTRAINT stock_unit_qc_finding_count_check CHECK (finding_count >= 0)
);

COMMENT ON TABLE public.stock_unit_qc IS
  'Hasil pemeriksaan QC per unit stok. condition_status/minus_severity tetap di stock_units.';
COMMENT ON COLUMN public.stock_unit_qc.results IS
  'Jawaban per butir QC: {"<butir_id>": [<indeks_opsi>]} — indeks 0 = Normal.';
COMMENT ON COLUMN public.stock_unit_qc.battery_health IS
  'Kesehatan baterai saat unit masuk (%). Wajib diisi saat QC, tidak menentukan kondisi unit.';

CREATE INDEX IF NOT EXISTS idx_stock_unit_qc_checked_at
  ON public.stock_unit_qc(checked_at DESC);

DROP TRIGGER IF EXISTS update_stock_unit_qc_updated_at ON public.stock_unit_qc;
CREATE TRIGGER update_stock_unit_qc_updated_at
  BEFORE UPDATE ON public.stock_unit_qc
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── 2. Kolom ringkas di stock_units ─────────────────────────
ALTER TABLE public.stock_units
  ADD COLUMN IF NOT EXISTS battery_health SMALLINT,
  ADD COLUMN IF NOT EXISTS qc_checked_at  TIMESTAMPTZ;

ALTER TABLE public.stock_units DROP CONSTRAINT IF EXISTS stock_units_battery_health_check;
ALTER TABLE public.stock_units
  ADD CONSTRAINT stock_units_battery_health_check
  CHECK (battery_health IS NULL OR battery_health BETWEEN 1 AND 100);

-- ── 3. View ringkasan QC ────────────────────────────────────
CREATE OR REPLACE VIEW public.stock_unit_qc_summary AS
SELECT
  u.id,
  u.imei,
  u.serial_number,
  u.product_id,
  u.branch_id,
  u.stock_status,
  u.condition_status,
  u.minus_severity,
  u.minus_description,
  u.battery_health,
  u.qc_checked_at,
  q.finding_count,
  q.notes            AS qc_notes,
  q.checked_by,
  q.checked_at
FROM public.stock_units u
LEFT JOIN public.stock_unit_qc q ON q.stock_unit_id = u.id;

-- ── 4. RLS ───────────────────────────────────────────────────
-- Sama seperti stock_units: semua user login boleh baca,
-- hanya admin yang boleh mengisi hasil QC.
ALTER TABLE public.stock_unit_qc ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Auth read stock_unit_qc" ON public.stock_unit_qc;
CREATE POLICY "Auth read stock_unit_qc"
  ON public.stock_unit_qc FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "Admin manage stock_unit_qc" ON public.stock_unit_qc;
CREATE POLICY "Admin manage stock_unit_qc"
  ON public.stock_unit_qc FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin_branch'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin_branch'));

-- ── 5. Grant (Postgres biasa tidak memberi default Supabase) ─
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_unit_qc TO authenticated;
