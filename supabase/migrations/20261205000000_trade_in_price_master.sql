-- Master harga produk untuk kalkulator trade-in.
--
-- Sumber data: sheet 'Harga Ambil' di file Simulator_Trade_In_Ivalora-3.xlsx
-- (harga jual IBOX dan BC per seri + storage, dari file Bayu).
--
-- Syarat: dengan rasio_harga_trade_in = 80%, kolom Harga Trade In di UI
-- menghasilkan angka yang sama dengan kolom 'Harga ambil IBOX/BC' di workbook.

-- ─────────────────────────────────────────────────────────────
-- Tabel
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.trade_in_price_master (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seri text NOT NULL,
  storage text NOT NULL,
  tipe text NOT NULL CHECK (tipe IN ('ibox','bc')),
  harga_jual bigint NOT NULL CHECK (harga_jual >= 0),
  -- diisi hanya bila admin_override Trade In per baris
  trade_in_override bigint CHECK (trade_in_override >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (seri, storage, tipe)
);

CREATE INDEX IF NOT EXISTS idx_trade_in_price_master_seri ON public.trade_in_price_master (seri);

CREATE TABLE IF NOT EXISTS public.trade_in_parameters (
  key text PRIMARY KEY,
  value numeric(18,6) NOT NULL,
  label text NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────────────────────────
-- Parameter (dari sheet 'Parameter' di workbook)
-- ─────────────────────────────────────────────────────────────
INSERT INTO public.trade_in_parameters (key, value, label, description) VALUES
  ('rasio_harga_trade_in', 0.8, 'Rasio harga trade-in', 'Harga trade-in = harga jual x rasio ini. Default 80%.'),
  ('rentang_tampil', 0.05, 'Rentang tampil ke customer (+/-)', 'Lebar rentang harga yang ditunjukkan ke customer.'),
  ('batas_pengurang', 0.6, 'Batas total pengurang (% harga dasar)', 'Di atas batas ini estimasi berhenti dan admin hubungi manual.'),
  ('bonus_iva', 200000, 'Bonus unit dulu beli di Ivalora (Rp)', 'Ditambahkan ke estimasi harga ambil.'),
  ('bonus_tradein', 300000, 'Bonus rencana trade-in (Rp)', 'Ditambahkan ke estimasi harga ambil.')
ON CONFLICT (key) DO NOTHING;

-- ─────────────────────────────────────────────────────────────
-- Trigger updated_at
-- ─────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS update_trade_in_price_master_updated_at ON public.trade_in_price_master;
CREATE TRIGGER update_trade_in_price_master_updated_at
  BEFORE UPDATE ON public.trade_in_price_master
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_trade_in_parameters_updated_at ON public.trade_in_parameters;
CREATE TRIGGER update_trade_in_parameters_updated_at
  BEFORE UPDATE ON public.trade_in_parameters
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.trade_in_price_master ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin manage trade_in_price_master" ON public.trade_in_price_master;
CREATE POLICY "Admin manage trade_in_price_master" ON public.trade_in_price_master TO authenticated
  USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)))
  WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));

ALTER TABLE public.trade_in_parameters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin manage trade_in_parameters" ON public.trade_in_parameters;
CREATE POLICY "Admin manage trade_in_parameters" ON public.trade_in_parameters TO authenticated
  USING ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)))
  WITH CHECK ((public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'admin_branch'::public.app_role)));
-- Seed master harga produk dari sheet 'Harga Ambil' (file Simulator_Trade_In_Ivalora-3.xlsx).
-- Kolom harga_jual diambil dari 'Harga jual IBOX (Rp)' dan 'Harga jual BC (Rp)';
-- harga trade-in dihitung di aplikasi dari parameter rasio_harga_trade_in (default 80%),
-- sehingga angka ini sama dengan kolom 'Harga ambil IBOX/BC' di workbook.
INSERT INTO public.trade_in_price_master (seri, storage, tipe, harga_jual) VALUES
  ('iPhone XR','64 GB','ibox',3999000),
  ('iPhone XR','64 GB','bc',3599100),
  ('iPhone XR','128 GB','ibox',4500000),
  ('iPhone XR','128 GB','bc',4050000),
  ('iPhone XR','256 GB','ibox',5000000),
  ('iPhone XR','256 GB','bc',4500000),
  ('iPhone 11','64 GB','ibox',4900000),
  ('iPhone 11','64 GB','bc',4410000),
  ('iPhone 11','128 GB','ibox',5700000),
  ('iPhone 11','128 GB','bc',5130000),
  ('iPhone 11','256 GB','ibox',6000000),
  ('iPhone 11','256 GB','bc',5400000),
  ('iPhone 11 Pro','64 GB','ibox',6000000),
  ('iPhone 11 Pro','64 GB','bc',5400000),
  ('iPhone 11 Pro','256 GB','ibox',6500000),
  ('iPhone 11 Pro','256 GB','bc',5850000),
  ('iPhone 11 Pro Max','64 GB','ibox',6500000),
  ('iPhone 11 Pro Max','64 GB','bc',5850000),
  ('iPhone 11 Pro Max','256 GB','ibox',7200000),
  ('iPhone 11 Pro Max','256 GB','bc',6480000),
  ('iPhone 12 Mini','64 GB','ibox',5000000),
  ('iPhone 12 Mini','64 GB','bc',4500000),
  ('iPhone 12 Mini','128 GB','ibox',5500000),
  ('iPhone 12 Mini','128 GB','bc',4950000),
  ('iPhone 12 Mini','256 GB','ibox',6000000),
  ('iPhone 12 Mini','256 GB','bc',5400000),
  ('iPhone 12','64 GB','ibox',5700000),
  ('iPhone 12','64 GB','bc',5130000),
  ('iPhone 12','128 GB','ibox',6500000),
  ('iPhone 12','128 GB','bc',5850000),
  ('iPhone 12','256 GB','ibox',6800000),
  ('iPhone 12','256 GB','bc',6120000),
  ('iPhone 12 Pro','128 GB','ibox',7600000),
  ('iPhone 12 Pro','128 GB','bc',6840000),
  ('iPhone 12 Pro','256 GB','ibox',8200000),
  ('iPhone 12 Pro','256 GB','bc',7380000),
  ('iPhone 12 Pro Max','128 GB','ibox',8500000),
  ('iPhone 12 Pro Max','128 GB','bc',7650000),
  ('iPhone 12 Pro Max','256 GB','ibox',8999000),
  ('iPhone 12 Pro Max','256 GB','bc',8099100),
  ('iPhone 13 Mini','128 GB','ibox',7250000),
  ('iPhone 13 Mini','128 GB','bc',6525000),
  ('iPhone 13 Mini','256 GB','ibox',7999000),
  ('iPhone 13 Mini','256 GB','bc',7199100),
  ('iPhone 13','128 GB','ibox',7900000),
  ('iPhone 13','128 GB','bc',7110000),
  ('iPhone 13','256 GB','ibox',8900000),
  ('iPhone 13','256 GB','bc',8010000),
  ('iPhone 13 Pro','128 GB','ibox',9500000),
  ('iPhone 13 Pro','128 GB','bc',8550000),
  ('iPhone 13 Pro','256 GB','ibox',10200000),
  ('iPhone 13 Pro','256 GB','bc',9180000),
  ('iPhone 13 Pro','512 GB','ibox',10700000),
  ('iPhone 13 Pro','512 GB','bc',9630000),
  ('iPhone 13 Pro Max','128 GB','ibox',10000000),
  ('iPhone 13 Pro Max','128 GB','bc',9000000),
  ('iPhone 13 Pro Max','256 GB','ibox',10900000),
  ('iPhone 13 Pro Max','256 GB','bc',9810000),
  ('iPhone 13 Pro Max','512 GB','ibox',11800000),
  ('iPhone 13 Pro Max','512 GB','bc',10620000),
  ('iPhone 14','128 GB','ibox',8950000),
  ('iPhone 14','128 GB','bc',8055000),
  ('iPhone 14','256 GB','ibox',9950000),
  ('iPhone 14','256 GB','bc',8955000),
  ('iPhone 14 Plus','128 GB','ibox',9500000),
  ('iPhone 14 Plus','128 GB','bc',8550000),
  ('iPhone 14 Plus','256 GB','ibox',10500000),
  ('iPhone 14 Plus','256 GB','bc',9450000),
  ('iPhone 14 Pro','128 GB','ibox',12450000),
  ('iPhone 14 Pro','128 GB','bc',11205000),
  ('iPhone 14 Pro','256 GB','ibox',13450000),
  ('iPhone 14 Pro','256 GB','bc',12105000),
  ('iPhone 14 Pro','512 GB','ibox',14200000),
  ('iPhone 14 Pro','512 GB','bc',12780000),
  ('iPhone 14 Pro','1 TB','ibox',14750000),
  ('iPhone 14 Pro','1 TB','bc',13275000),
  ('iPhone 14 Pro Max','128 GB','ibox',13200000),
  ('iPhone 14 Pro Max','128 GB','bc',11880000),
  ('iPhone 14 Pro Max','256 GB','ibox',14200000),
  ('iPhone 14 Pro Max','256 GB','bc',12780000),
  ('iPhone 14 Pro Max','512 GB','ibox',15250000),
  ('iPhone 14 Pro Max','512 GB','bc',13725000),
  ('iPhone 14 Pro Max','1 TB','ibox',15500000),
  ('iPhone 14 Pro Max','1 TB','bc',13950000),
  ('iPhone 15','128 GB','ibox',10300000),
  ('iPhone 15','128 GB','bc',9270000),
  ('iPhone 15','256 GB','ibox',11999000),
  ('iPhone 15','256 GB','bc',10799100),
  ('iPhone 15 Plus','128 GB','ibox',11300000),
  ('iPhone 15 Plus','128 GB','bc',10170000),
  ('iPhone 15 Plus','256 GB','ibox',12750000),
  ('iPhone 15 Plus','256 GB','bc',11475000),
  ('iPhone 15 Pro','128 GB','ibox',14200000),
  ('iPhone 15 Pro','128 GB','bc',12780000),
  ('iPhone 15 Pro','256 GB','ibox',15300000),
  ('iPhone 15 Pro','256 GB','bc',13770000),
  ('iPhone 15 Pro','512 GB','ibox',16750000),
  ('iPhone 15 Pro','512 GB','bc',15075000),
  ('iPhone 15 Pro Max','256 GB','ibox',15999000),
  ('iPhone 15 Pro Max','256 GB','bc',14399100),
  ('iPhone 15 Pro Max','512 GB','ibox',17250000),
  ('iPhone 15 Pro Max','512 GB','bc',15525000),
  ('iPhone 15 Pro Max','1 TB','ibox',17999000),
  ('iPhone 15 Pro Max','1 TB','bc',16199100),
  ('iPhone 16','128 GB','ibox',13500000),
  ('iPhone 16','128 GB','bc',12150000),
  ('iPhone 16','256 GB','ibox',14900000),
  ('iPhone 16','256 GB','bc',13410000),
  ('iPhone 16 Plus','128 GB','ibox',15000000),
  ('iPhone 16 Plus','128 GB','bc',13500000),
  ('iPhone 16 Plus','256 GB','ibox',16000000),
  ('iPhone 16 Plus','256 GB','bc',14400000),
  ('iPhone 16 Pro','128 GB','ibox',16250000),
  ('iPhone 16 Pro','128 GB','bc',14625000),
  ('iPhone 16 Pro','256 GB','ibox',17500000),
  ('iPhone 16 Pro','256 GB','bc',15750000),
  ('iPhone 16 Pro','512 GB','ibox',18500000),
  ('iPhone 16 Pro','512 GB','bc',16650000),
  ('iPhone 16 Pro Max','256 GB','ibox',17999000),
  ('iPhone 16 Pro Max','256 GB','bc',16199100),
  ('iPhone 16 Pro Max','512 GB','ibox',20500000),
  ('iPhone 16 Pro Max','512 GB','bc',18450000),
  ('iPhone 17','256 GB','ibox',16500000),
  ('iPhone 17','256 GB','bc',14850000),
  ('iPhone 17 Air','256 GB','ibox',15500000),
  ('iPhone 17 Air','256 GB','bc',13950000),
  ('iPhone 17 Pro','256 GB','ibox',21000000),
  ('iPhone 17 Pro','256 GB','bc',18900000),
  ('iPhone 17 Pro','512 GB','ibox',25250000),
  ('iPhone 17 Pro','512 GB','bc',22725000),
  ('iPhone 17 Pro Max','256 GB','ibox',22500000),
  ('iPhone 17 Pro Max','256 GB','bc',20250000),
  ('iPhone 17 Pro Max','512 GB','ibox',27000000),
  ('iPhone 17 Pro Max','512 GB','bc',24300000),
  ('iPhone 17 Pro Max','1 TB','ibox',30000000),
  ('iPhone 17 Pro Max','1 TB','bc',27000000)
ON CONFLICT (seri, storage, tipe) DO NOTHING;
