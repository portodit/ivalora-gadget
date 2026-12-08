-- Pengaturan engine trade-in (nilai yang bisa diubah admin).
--
-- Sumber data: file Simulator_Trade_In_Ivalora-3.xlsx
--   sheet 'Fisik dan Kelengkapan' -> trade_in_physical_grades, trade_in_completeness
--   sheet 'Battery per BH'        -> trade_in_battery_bands
--   sheet 'Pengurang per Seri'    -> trade_in_deductions
--
-- Sheet 'Data Servis' (pricelist acuan i-Moji) tidak disimpan sebagai tabel
-- yang bisa diedit: sheet 'Pengurang per Seri' sudah merupakan nilai turunannya
-- yang dipakai kalkulator.

-- ─────────────────────────────────────────────────────────────
-- Tabel
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.trade_in_physical_grades (
  grade text PRIMARY KEY,
  label text NOT NULL,
  deduction bigint NOT NULL DEFAULT 0 CHECK (deduction >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.trade_in_completeness (
  key text PRIMARY KEY,
  label text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('deduction','bonus')),
  value bigint NOT NULL DEFAULT 0 CHECK (value >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.trade_in_battery_bands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  min_bh numeric(5,2) NOT NULL,
  max_bh numeric(5,2),
  label text NOT NULL,
  percent numeric(6,4) NOT NULL CHECK (percent >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.trade_in_deductions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seri text NOT NULL,
  part_key text NOT NULL,
  amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (seri, part_key)
);

CREATE INDEX IF NOT EXISTS idx_trade_in_deductions_seri ON public.trade_in_deductions (seri);

-- ─────────────────────────────────────────────────────────────
-- Trigger updated_at
-- ─────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS update_trade_in_physical_grades_updated_at ON public.trade_in_physical_grades;
CREATE TRIGGER update_trade_in_physical_grades_updated_at
  BEFORE UPDATE ON public.trade_in_physical_grades
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_trade_in_completeness_updated_at ON public.trade_in_completeness;
CREATE TRIGGER update_trade_in_completeness_updated_at
  BEFORE UPDATE ON public.trade_in_completeness
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_trade_in_battery_bands_updated_at ON public.trade_in_battery_bands;
CREATE TRIGGER update_trade_in_battery_bands_updated_at
  BEFORE UPDATE ON public.trade_in_battery_bands
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_trade_in_deductions_updated_at ON public.trade_in_deductions;
CREATE TRIGGER update_trade_in_deductions_updated_at
  BEFORE UPDATE ON public.trade_in_deductions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.trade_in_physical_grades ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin manage trade_in_physical_grades" ON public.trade_in_physical_grades;
CREATE POLICY "Admin manage trade_in_physical_grades" ON public.trade_in_physical_grades TO authenticated
  USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)))
  WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));

ALTER TABLE public.trade_in_completeness ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin manage trade_in_completeness" ON public.trade_in_completeness;
CREATE POLICY "Admin manage trade_in_completeness" ON public.trade_in_completeness TO authenticated
  USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)))
  WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));

ALTER TABLE public.trade_in_battery_bands ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin manage trade_in_battery_bands" ON public.trade_in_battery_bands;
CREATE POLICY "Admin manage trade_in_battery_bands" ON public.trade_in_battery_bands TO authenticated
  USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)))
  WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));

ALTER TABLE public.trade_in_deductions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin manage trade_in_deductions" ON public.trade_in_deductions;
CREATE POLICY "Admin manage trade_in_deductions" ON public.trade_in_deductions TO authenticated
  USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)))
  WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));
