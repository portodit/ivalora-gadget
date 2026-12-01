-- ============================================================
-- IVALORA — Tujuan Trade-In (Tukar Tambah / Jual Putus)
--
-- Halaman Trade-In kini mewajibkan customer login, jadi permintaan
-- bisa dikaitkan ke akunnya dan alasannya (tujuan) ikut tersimpan.
--
-- Idempoten: boleh dijalankan berulang.
-- ============================================================

-- Tujuan: 'tukar_tambah' = tukar iPhone dengan unit di Ivalora Gadget,
--          'jual_putus'   = jual unit tanpa tukar.
-- NULL untuk permintaan lama (sebelum kolom ini ada).
ALTER TABLE public.trade_in_requests
  ADD COLUMN IF NOT EXISTS purpose TEXT;

ALTER TABLE public.trade_in_requests
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'trade_in_requests_purpose_check'
      AND conrelid = 'public.trade_in_requests'::regclass
  ) THEN
    ALTER TABLE public.trade_in_requests
      ADD CONSTRAINT trade_in_requests_purpose_check
      CHECK (purpose IS NULL OR purpose IN ('tukar_tambah', 'jual_putus'));
  END IF;
END $$;

COMMENT ON COLUMN public.trade_in_requests.purpose IS
  'Tujuan trade-in: tukar_tambah (tukar dengan unit di toko) atau jual_putus (jual tanpa tukar).';

CREATE INDEX IF NOT EXISTS idx_trade_in_requests_user_id
  ON public.trade_in_requests(user_id);
