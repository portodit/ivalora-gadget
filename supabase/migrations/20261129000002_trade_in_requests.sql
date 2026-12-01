-- ============================================================
-- IVALORA — Permintaan Trade-In dari customer
--
-- Halaman Trade-In publik (src/pages/customer/trade-in) mengirim
-- isian kondisi unit tanpa login, jadi tabel ini harus bisa di-insert
-- oleh peran "anon" (anon key) dan hanya dibaca admin.
--
-- Yang disimpan:
--   - answers    : JSONB jawaban checklist per butir
--                  {"k": "sl", "f": ["bi"], "faceid": "ok", ...}
--   - findings   : JSONB ringkasan temuan (butir selain "Normal")
--                  [{"label": "Layar dan bodi > Goresan halus", ...}]
--   - finding_count : jumlah temuan
--
-- Status: pending → in_review → contacted → approved / rejected / cancelled
-- (approved = teknisi sudah cek unitnya di toko, belum tentu sudah jadi transaksi)
--
-- Idempoten: boleh dijalankan berulang.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.trade_in_requests (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name    TEXT   NOT NULL,
  customer_phone   TEXT   NOT NULL,
  customer_email   TEXT,
  product_type     TEXT   NOT NULL DEFAULT 'iPhone',
  warranty_type    TEXT,
  model            TEXT   NOT NULL,
  has_original_box BOOLEAN,
  imei1            TEXT,
  imei2            TEXT,
  icloud_status    TEXT,
  battery_health   SMALLINT,
  notes            TEXT,
  answers          JSONB  NOT NULL DEFAULT '{}'::jsonb,
  findings         JSONB  NOT NULL DEFAULT '[]'::jsonb,
  finding_count    INTEGER NOT NULL DEFAULT 0,
  status           TEXT   NOT NULL DEFAULT 'pending',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT trade_in_requests_battery_health_check
    CHECK (battery_health IS NULL OR battery_health BETWEEN 1 AND 100),
  CONSTRAINT trade_in_requests_finding_count_check CHECK (finding_count >= 0),
  CONSTRAINT trade_in_requests_status_check
    CHECK (status IN ('pending', 'in_review', 'contacted', 'approved', 'rejected', 'cancelled')),
  CONSTRAINT trade_in_requests_contact_check
    CHECK (length(btrim(customer_name)) > 0 AND length(btrim(customer_phone)) > 0)
);

COMMENT ON TABLE public.trade_in_requests IS
  'Permintaan Trade-In dari customer (halaman publik /tukar-tukar).';
COMMENT ON COLUMN public.trade_in_requests.answers IS
  'Jawaban checklist Trade-In: {"<butir_id>": "<nilai>" | ["<nilai>", ...]}. Nilai "ok" = normal.';
COMMENT ON COLUMN public.trade_in_requests.findings IS
  'Ringkasan temuan kondisi (butir selain normal) hasil isian customer.';

CREATE INDEX IF NOT EXISTS idx_trade_in_requests_created_at
  ON public.trade_in_requests(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trade_in_requests_status
  ON public.trade_in_requests(status);

CREATE INDEX IF NOT EXISTS idx_trade_in_requests_phone
  ON public.trade_in_requests(customer_phone);

DROP TRIGGER IF EXISTS update_trade_in_requests_updated_at ON public.trade_in_requests;
CREATE TRIGGER update_trade_in_requests_updated_at
  BEFORE UPDATE ON public.trade_in_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── RLS ───────────────────────────────────────────────────
-- Pelanggan tidak login, jadi insert boleh untuk anon.
-- Baca/ubah hanya admin.
ALTER TABLE public.trade_in_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public create trade_in_requests" ON public.trade_in_requests;
CREATE POLICY "Public create trade_in_requests"
  ON public.trade_in_requests FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admin read trade_in_requests" ON public.trade_in_requests;
CREATE POLICY "Admin read trade_in_requests"
  ON public.trade_in_requests FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin_branch'));

DROP POLICY IF EXISTS "Admin update trade_in_requests" ON public.trade_in_requests;
CREATE POLICY "Admin update trade_in_requests"
  ON public.trade_in_requests FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin_branch'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin_branch'));

DROP POLICY IF EXISTS "Admin delete trade_in_requests" ON public.trade_in_requests;
CREATE POLICY "Admin delete trade_in_requests"
  ON public.trade_in_requests FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin_branch'));

-- ── Grant (Postgres biasa tidak memberi default Supabase) ─
GRANT INSERT ON public.trade_in_requests TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trade_in_requests TO authenticated;
GRANT ALL ON public.trade_in_requests TO service_role;
