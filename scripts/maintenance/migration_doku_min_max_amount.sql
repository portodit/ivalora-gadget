-- ============================================================
-- DOKU Payment Channels — Tambah kolom min/max amount
-- Run di: Supabase Dashboard → SQL Editor
-- Project: mreqldvlkkedcgyxcaon (dev) & lhizerdgzshgmbygqugu (prod)
-- ============================================================

-- 1. Tambah kolom
ALTER TABLE public.doku_payment_channels
  ADD COLUMN IF NOT EXISTS min_amount bigint NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS max_amount bigint DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS max_amount_note text DEFAULT NULL;

-- 2. Populate data sesuai dokumentasi resmi DOKU
-- Virtual Account
UPDATE public.doku_payment_channels SET min_amount = 10000,  max_amount = 50000000,     max_amount_note = NULL WHERE channel_key = 'va_bca';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 50000000,     max_amount_note = NULL WHERE channel_key = 'va_bni';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 50000000000,  max_amount_note = 'same bank; IDR 500.000.000 interbank' WHERE channel_key = 'va_bri';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 300000000,    max_amount_note = 'same bank; IDR 500.000.000 interbank' WHERE channel_key = 'va_mandiri';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 100000000,    max_amount_note = NULL WHERE channel_key = 'va_bsi';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 9999999999,   max_amount_note = NULL WHERE channel_key = 'va_permata';
UPDATE public.doku_payment_channels SET min_amount = 10000,  max_amount = 50000000000,  max_amount_note = NULL WHERE channel_key = 'va_cimb';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 2000000000,   max_amount_note = 'same bank; IDR 200.000.000 interbank' WHERE channel_key = 'va_danamon';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 9999999999,   max_amount_note = NULL WHERE channel_key = 'va_btn';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 10000000000,  max_amount_note = 'same bank; IDR 200.000.000 interbank' WHERE channel_key = 'va_maybank';
UPDATE public.doku_payment_channels SET min_amount = 10000,  max_amount = NULL,         max_amount_note = 'Depends on bank account balance and account type' WHERE channel_key = 'va_bnc';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 5000000000,   max_amount_note = 'same bank; IDR 50.000.000 interbank' WHERE channel_key = 'va_sinarmas';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 250000000,    max_amount_note = NULL WHERE channel_key = 'va_doku';

-- e-Wallet
UPDATE public.doku_payment_channels SET min_amount = 10000,  max_amount = 20000000,     max_amount_note = 'IDR 2.000.000 non-KYC; IDR 20.000.000 KYC' WHERE channel_key = 'ew_ovo';
UPDATE public.doku_payment_channels SET min_amount = 10000,  max_amount = NULL,         max_amount_note = NULL WHERE channel_key = 'ew_dana';
UPDATE public.doku_payment_channels SET min_amount = 10000,  max_amount = 20000000,     max_amount_note = 'IDR 2.000.000 non-KYC; IDR 20.000.000 KYC' WHERE channel_key = 'ew_shopeepay';
UPDATE public.doku_payment_channels SET min_amount = 10000,  max_amount = NULL,         max_amount_note = NULL WHERE channel_key = 'ew_linkaja';
UPDATE public.doku_payment_channels SET min_amount = 10000,  max_amount = NULL,         max_amount_note = NULL WHERE channel_key = 'ew_doku';

-- PayLater
UPDATE public.doku_payment_channels SET min_amount = 1000000, max_amount = 30000000,   max_amount_note = 'Pay 30 days: no min, max IDR 3.000.000; Cicilan: min IDR 1.000.000, max IDR 30.000.000' WHERE channel_key = 'pl_kredivo';
UPDATE public.doku_payment_channels SET min_amount = 1,       max_amount = NULL,        max_amount_note = 'Depends on customer credit line' WHERE channel_key = 'pl_akulaku';
UPDATE public.doku_payment_channels SET min_amount = 10000,   max_amount = NULL,        max_amount_note = NULL WHERE channel_key = 'pl_indodana';
UPDATE public.doku_payment_channels SET min_amount = 1,       max_amount = NULL,        max_amount_note = 'Depends on customer credit line' WHERE channel_key = 'pl_briceria';

-- QRIS
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 10000000,     max_amount_note = NULL WHERE channel_key = 'qris';

-- OTC (Convenience Store)
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 5000000,      max_amount_note = 'IDR 5.000.000 debit; IDR 2.500.000 cash' WHERE channel_key = 'otc_alfa';
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = 5000000,      max_amount_note = 'IDR 5.000.000 debit or cash' WHERE channel_key = 'otc_indomaret';

-- Credit Card
UPDATE public.doku_payment_channels SET min_amount = 1,      max_amount = NULL,         max_amount_note = 'Individual credit card limit; some issuers min IDR 10.000' WHERE channel_key = 'cc';
