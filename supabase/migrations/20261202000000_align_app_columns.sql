-- Penyesuaian skema agar cocok dengan kode aplikasi.
--
-- Baseline (20250101000000) diambil dari DB Supabase lokal yang terbukti bekerja,
-- tetapi beberapa kolom yang dibaca/di-tulis frontend tidak ada di DB tersebut,
-- dan satu tabel (doku_payment_channels) belum pernah dibuat oleh migration manapun.
--
-- Semua kolom dibuat nullable / ber-default supaya data lama tetap valid.

-- ─────────────────────────────────────────────────────────────
-- Tabel yang belum pernah dibuat
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.doku_payment_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_key text NOT NULL UNIQUE,
  doku_method text,
  display_name text NOT NULL,
  full_name text,
  section text,
  is_enabled boolean NOT NULL DEFAULT true,
  partner_service_id text,
  snap_supported boolean NOT NULL DEFAULT false,
  fee_label text,
  logo_url text,
  sort_order integer NOT NULL DEFAULT 0,
  min_amount bigint,
  max_amount bigint,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doku_payment_channels_section
  ON public.doku_payment_channels (section);
CREATE INDEX IF NOT EXISTS idx_doku_payment_channels_sort_order
  ON public.doku_payment_channels (sort_order);

-- ─────────────────────────────────────────────────────────────
-- transactions — kolom yang dipakai RiwayatTransaksiPage / POSPage / detail
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS subtotal bigint DEFAULT 0;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS discount_amount bigint DEFAULT 0;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS payment_method_id uuid;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS discount_code text;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS confirmed_at timestamptz;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS created_by uuid;

-- ─────────────────────────────────────────────────────────────
-- stock_units — foto unit (KatalogFormPage)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.stock_units ADD COLUMN IF NOT EXISTS unit_photo_url text;
ALTER TABLE public.stock_units ADD COLUMN IF NOT EXISTS unit_photo_urls text[];

-- ─────────────────────────────────────────────────────────────
-- discount_codes (DiscountCodesPage)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.discount_codes ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE public.discount_codes ADD COLUMN IF NOT EXISTS is_stackable boolean DEFAULT false;
ALTER TABLE public.discount_codes ADD COLUMN IF NOT EXISTS buy_quantity integer;
ALTER TABLE public.discount_codes ADD COLUMN IF NOT EXISTS get_quantity integer;
ALTER TABLE public.discount_codes ADD COLUMN IF NOT EXISTS created_by uuid;

-- ─────────────────────────────────────────────────────────────
-- sale_campaigns / sale_campaign_items (DiskonSalePage, LandingPage)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.sale_campaigns ADD COLUMN IF NOT EXISTS subtitle text;
ALTER TABLE public.sale_campaigns ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.sale_campaigns ADD COLUMN IF NOT EXISTS banner_urls text[];
ALTER TABLE public.sale_campaigns ADD COLUMN IF NOT EXISTS show_popup boolean DEFAULT false;
ALTER TABLE public.sale_campaigns ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE public.sale_campaigns ADD COLUMN IF NOT EXISTS updated_by uuid;

ALTER TABLE public.sale_campaign_items ADD COLUMN IF NOT EXISTS series text;
ALTER TABLE public.sale_campaign_items ADD COLUMN IF NOT EXISTS storage_gb integer;
ALTER TABLE public.sale_campaign_items ADD COLUMN IF NOT EXISTS warranty_type text;
ALTER TABLE public.sale_campaign_items ADD COLUMN IF NOT EXISTS discount_type text;
ALTER TABLE public.sale_campaign_items ADD COLUMN IF NOT EXISTS discount_value bigint;

-- ─────────────────────────────────────────────────────────────
-- activity_logs — format penulisan oleh src/lib/admin/laporan/activity-log.ts
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS actor_id uuid;
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS actor_email text;
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS actor_role text;
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS target_id text;
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS target_email text;
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS metadata jsonb;
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS branch_id uuid;

-- ─────────────────────────────────────────────────────────────
-- customer_addresses — alamat wilayah dari API RajaOngkir (CustomerAddressPage)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS full_name text;
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS province_code text;
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS province_name text;
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS regency_code text;
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS regency_name text;
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS district_code text;
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS district_name text;
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS village_code text;
ALTER TABLE public.customer_addresses ADD COLUMN IF NOT EXISTS village_name text;

-- ─────────────────────────────────────────────────────────────
-- flash_sale_settings
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.flash_sale_settings ADD COLUMN IF NOT EXISTS default_discount_type text;
ALTER TABLE public.flash_sale_settings ADD COLUMN IF NOT EXISTS default_discount_value bigint;
ALTER TABLE public.flash_sale_settings ADD COLUMN IF NOT EXISTS default_shipping_type text;
ALTER TABLE public.flash_sale_settings ADD COLUMN IF NOT EXISTS default_shipping_value bigint;
ALTER TABLE public.flash_sale_settings ADD COLUMN IF NOT EXISTS gradient_start text;
ALTER TABLE public.flash_sale_settings ADD COLUMN IF NOT EXISTS gradient_end text;

-- ─────────────────────────────────────────────────────────────
-- reviews (UlasanPage)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS reviewer_name text;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS review_text text;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS source text;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS categories text[];

-- ─────────────────────────────────────────────────────────────
-- kolom kecil di berbagai tabel
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.payment_methods ADD COLUMN IF NOT EXISTS qris_image_url text;
ALTER TABLE public.opname_schedules ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE public.warranty_claims ADD COLUMN IF NOT EXISTS created_by uuid;
