-- Multi-profil SMTP dengan pelacakan kuota + failover otomatis.
--
-- Ivalora memakai beberapa akun Gmail untuk kirim email (OTP login, notifikasi).
-- Setiap akun Gmail punya kuota kirim harian, jadi sistem ini:
--   1. menghitung pemakaian sendiri per profil (used_count vs daily_limit)
--   2. otomatis pindah ke profil lain saat kuota profil pertama habis
--   3. melacak kapan kuota terisi lagi (window_started_at + window_minutes)
--
-- App password disimpan di tabel terpisah (smtp_credentials) yang HANYA bisa diakses
-- service_role, supaya tidak pernah ikut terkirim ke browser.

-- ─────────────────────────────────────────────────────────────
-- Tabel
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.smtp_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  email text NOT NULL UNIQUE,
  host text NOT NULL DEFAULT 'smtp.gmail.com',
  port integer NOT NULL DEFAULT 465,
  use_tls boolean NOT NULL DEFAULT true,
  daily_limit integer NOT NULL DEFAULT 500 CHECK (daily_limit > 0),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  window_started_at timestamptz,
  window_minutes integer NOT NULL DEFAULT 1440 CHECK (window_minutes > 0),
  cooldown_until timestamptz,
  priority integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','limited','error')),
  last_used_at timestamptz,
  last_error text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smtp_profiles_priority ON public.smtp_profiles (priority);
CREATE INDEX IF NOT EXISTS idx_smtp_profiles_status ON public.smtp_profiles (status);

CREATE TABLE IF NOT EXISTS public.smtp_credentials (
  profile_id uuid PRIMARY KEY REFERENCES public.smtp_profiles(id) ON DELETE CASCADE,
  app_password text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.smtp_send_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid REFERENCES public.smtp_profiles(id) ON DELETE SET NULL,
  profile_label text,
  recipient text NOT NULL,
  subject text,
  status text NOT NULL CHECK (status IN ('sent','failed','skipped')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smtp_send_logs_created_at ON public.smtp_send_logs (created_at DESC);

-- ─────────────────────────────────────────────────────────────
-- Klaim profil untuk dipakai kirim email
--
-- Memilih profil dengan prioritas tertinggi yang masih punya kuota, lalu menaikkan
-- counter-nya dalam satu transaksi. Baris dikunci (SKIP LOCKED) supaya dua edge
-- function yang jalan bersamaan tidak memilih profil yang sama.
-- Mengembalikan null kalau tidak ada profil yang bisa dipakai.
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.smtp_claim_profile()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.smtp_profiles;
BEGIN
  -- Jendela kuota yang sudah habis → reset counter, lepaskan status limited/cooldown.
  UPDATE public.smtp_profiles
     SET used_count = 0,
         window_started_at = NULL,
         cooldown_until = NULL,
         status = 'active',
         updated_at = now()
   WHERE window_started_at IS NOT NULL
     AND window_started_at + (window_minutes || ' minutes')::interval <= now()
     AND (used_count > 0 OR status <> 'active' OR cooldown_until IS NOT NULL);

  -- Ambil profil dengan prioritas tertinggi yang masih punya kuota.
  SELECT * INTO v_profile
    FROM public.smtp_profiles
   WHERE is_active
     AND used_count < daily_limit
     AND (cooldown_until IS NULL OR cooldown_until <= now())
     AND status <> 'error'
   ORDER BY priority ASC, used_count ASC, COALESCE(last_used_at, '-infinity'::timestamptz) ASC
   FOR UPDATE SKIP LOCKED
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Klaim satu slot kuota.
  UPDATE public.smtp_profiles
     SET used_count = used_count + 1,
         window_started_at = COALESCE(window_started_at, now()),
         last_used_at = now(),
         updated_at = now()
   WHERE id = v_profile.id
   RETURNING * INTO v_profile;

  RETURN to_jsonb(v_profile);
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- Laporkan hasil kirim ke profil yang dipakai
--
-- p_limit_hit = true berarti Gmail sendiri yang menolak karena kuota akun habis,
-- sehingga profil ditahan sampai jendela kuota berikutnya. Error lain (kredensial
-- salah, jaringan) mengembalikan slot kuota yang sempat diklaim.
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.smtp_report_result(
  p_profile_id uuid,
  p_success boolean,
  p_error text DEFAULT NULL,
  p_limit_hit boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_success THEN
    UPDATE public.smtp_profiles
       SET status = 'active',
           cooldown_until = NULL,
           last_error = NULL,
           updated_at = now()
     WHERE id = p_profile_id;
    RETURN;
  END IF;

  IF p_limit_hit THEN
    UPDATE public.smtp_profiles
       SET status = 'limited',
           used_count = daily_limit,
           cooldown_until = COALESCE(window_started_at, now()) + (window_minutes || ' minutes')::interval,
           last_error = COALESCE(p_error, 'Kuota harian SMTP habis'),
           updated_at = now()
     WHERE id = p_profile_id;
    RETURN;
  END IF;

  UPDATE public.smtp_profiles
     SET status = 'error',
         used_count = GREATEST(used_count - 1, 0),
         cooldown_until = now() + interval '15 minutes',
         last_error = COALESCE(p_error, 'Gagal kirim email'),
         updated_at = now()
   WHERE id = p_profile_id;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- Reset manual pemakaian satu profil (tombol "Reset pemakaian" di UI)
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.smtp_reset_usage(p_profile_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.smtp_profiles
     SET used_count = 0,
         window_started_at = NULL,
         cooldown_until = NULL,
         status = 'active',
         last_error = NULL,
         updated_at = now()
   WHERE id = p_profile_id;
$$;

-- ─────────────────────────────────────────────────────────────
-- Catat riwayat pengiriman
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.smtp_log_send(
  p_profile_id uuid,
  p_profile_label text,
  p_recipient text,
  p_subject text,
  p_status text,
  p_error text DEFAULT NULL
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.smtp_send_logs (profile_id, profile_label, recipient, subject, status, error_message)
  VALUES (p_profile_id, p_profile_label, p_recipient, p_subject, p_status, p_error);
$$;

-- ─────────────────────────────────────────────────────────────
-- RLS
--
-- Ketiga tabel ini tidak punya policy untuk anon/authenticated: satu-satunya jalan
-- akses adalah edge function yang memakai service_role. Dengan begitu app password
-- tidak pernah sampai ke browser, dan kuota tidak bisa dimanipulasi dari sisi klien.
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.smtp_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smtp_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smtp_send_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.smtp_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.smtp_credentials TO service_role;
GRANT SELECT, INSERT ON public.smtp_send_logs TO service_role;
GRANT EXECUTE ON FUNCTION public.smtp_claim_profile() TO service_role;
GRANT EXECUTE ON FUNCTION public.smtp_report_result(uuid, boolean, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.smtp_reset_usage(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.smtp_log_send(uuid, text, text, text, text, text) TO service_role;
