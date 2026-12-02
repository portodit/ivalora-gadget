-- ============================================================
-- IVALORA — Pengecekan IMEI Bea Cukai (CEIR) per unit stok
--
-- Registrasi IMEI dicek ke database CEIR Bea Cukai lewat Tasya AI
-- (DJBC). Pengecekan dilakukan manual oleh admin/officer lewat
-- tombol "Periksa IMEI" — bukan otomatis.
--
-- Kalau Tasya API tidak memberikan hasil (tidak terdaftar, gagal,
-- atau format tidak valid), admin/officer cek manual di website
-- Bea Cukai lalu menekan tombol "Sudah dicek" — hasil manual
-- dicatat sebagai status "registered" dengan source "manual".
-- Foto bukti dari website Bea Cukai tetap bisa diunggah sebagai
-- lampiran, tapi tidak lagi dipaksa.
--
-- Constraint evidence_url memaksa baris non-"registered" selalu
-- punya bukti foto — jadi data yang masuk ke DB sudah lengkap.
--
-- Idempoten: boleh dijalankan berulang.
-- ============================================================

-- ── 1. Tabel hasil cek IMEI Bea Cukai per unit ───────────────
CREATE TABLE IF NOT EXISTS public.stock_unit_bc_checks (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_unit_id UUID NOT NULL REFERENCES public.stock_units(id) ON DELETE CASCADE,
  imei          TEXT NOT NULL,
  status        TEXT NOT NULL,
  source        TEXT NOT NULL DEFAULT 'api',
  registered_at TEXT,
  message       TEXT,
  evidence_url  TEXT,
  checked_by    UUID,
  checked_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stock_unit_bc_checks_status_check
    CHECK (status IN ('registered', 'not_registered', 'invalid', 'error')),
  CONSTRAINT stock_unit_bc_checks_source_check
    CHECK (source IN ('api', 'manual')),
  CONSTRAINT stock_unit_bc_checks_evidence_check
    CHECK (status = 'registered' OR evidence_url IS NOT NULL)
);

-- Instalasi yang sudah punya tabel ini sebelum kolom "source" ada.
ALTER TABLE public.stock_unit_bc_checks
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'api';
ALTER TABLE public.stock_unit_bc_checks
  DROP CONSTRAINT IF EXISTS stock_unit_bc_checks_source_check;
ALTER TABLE public.stock_unit_bc_checks
  ADD CONSTRAINT stock_unit_bc_checks_source_check CHECK (source IN ('api', 'manual'));

COMMENT ON TABLE public.stock_unit_bc_checks IS
  'Hasil pengecekan registrasi IMEI ke database CEIR Bea Cukai per unit stok.';
COMMENT ON COLUMN public.stock_unit_bc_checks.status IS
  'registered | not_registered | invalid | error — hasil Tasya AI, atau registered bila dikonfirmasi manual.';
COMMENT ON COLUMN public.stock_unit_bc_checks.source IS
  'api = hasil Tasya AI; manual = dikonfirmasi admin/officer setelah cek di website Bea Cukai.';
COMMENT ON COLUMN public.stock_unit_bc_checks.evidence_url IS
  'Foto bukti pengecekan di website Bea Cukai. Wajib ada kalau status bukan registered.';
COMMENT ON COLUMN public.stock_unit_bc_checks.registered_at IS
  'Tanggal registrasi CEIR seperti dilaporkan Tasya AI (teks apa adanya).';

-- Satu baris cek per unit; pengecekan ulang menimpa baris lama.
CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_unit_bc_checks_unit
  ON public.stock_unit_bc_checks(stock_unit_id);

CREATE INDEX IF NOT EXISTS idx_stock_unit_bc_checks_imei
  ON public.stock_unit_bc_checks(imei);

CREATE INDEX IF NOT EXISTS idx_stock_unit_bc_checks_checked_at
  ON public.stock_unit_bc_checks(checked_at DESC);

DROP TRIGGER IF EXISTS update_stock_unit_bc_checks_updated_at ON public.stock_unit_bc_checks;
CREATE TRIGGER update_stock_unit_bc_checks_updated_at
  BEFORE UPDATE ON public.stock_unit_bc_checks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ── 2. RLS ────────────────────────────────────────────────────
-- Semua user login boleh baca; yang boleh mengisi hasil cek +
-- bukti adalah admin (super_admin/admin_branch) dan officer
-- (employee).
ALTER TABLE public.stock_unit_bc_checks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Auth read stock_unit_bc_checks" ON public.stock_unit_bc_checks;
CREATE POLICY "Auth read stock_unit_bc_checks"
  ON public.stock_unit_bc_checks FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "Admin manage stock_unit_bc_checks" ON public.stock_unit_bc_checks;
CREATE POLICY "Admin manage stock_unit_bc_checks"
  ON public.stock_unit_bc_checks FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_role(auth.uid(), 'admin_branch')
    OR public.has_role(auth.uid(), 'employee')
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_role(auth.uid(), 'admin_branch')
    OR public.has_role(auth.uid(), 'employee')
  );

-- ── 3. Grant (Postgres biasa tidak memberi default Supabase) ─
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_unit_bc_checks TO authenticated;
