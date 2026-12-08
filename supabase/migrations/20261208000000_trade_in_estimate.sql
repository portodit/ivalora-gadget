-- Estimasi harga trade-in — cerminan sheet 'Trade-In Simulator' pada file
-- Simulator_Trade_In_Ivalora-3.xlsx (sumber: file dari Bayu).
--
-- Fungsi ini menghitung ulang rumus di sheet itu persis:
--   H6  harga ambil dasar   = harga jual x rasio  (atau override manual)
--   H7  pengurang fisik    = grade fisik A-E
--   H8  pengurang baterai  = D20 x persen BH  (non-ori: harga penuh)
--   H9  pengurang fungsi QC= sum titik PENGURANG yang gagal
--   H10 pengurang kelengkapan + tambahan garansi
--   H11 total pengurang    = H7+H8+H9+H10
--   H12 total pengurang %  = H11/H6
--   H13 bonus unit dulu dibeli di Ivalora
--   H14 bonus rencana trade-in
--   H15 estimasi harga ambil = MAX(H6-H11+H13+H14, 0)
--   H16/H17 rentang tampil  = H15 x (1 -/+ rentang_tampil)
--
-- Status (H5) mengikuti urutan IFS di sheet:
--   "Pilih seri dan storage" -> "TIDAK DITERIMA (unit inter)"
--   -> "TIDAK DITERIMA (iCloud/IMEI)" -> "Harga dasar belum ada"
--   -> "ADMIN HUBUNGI MANUAL" -> "ADMIN HUBUNGI MANUAL (pengurang melebihi batas)"
--   -> "Estimasi otomatis"

-- Kolom baru di trade_in_requests: simpan hasil estimasi supaya admin
-- bisa langsung melihat angkanya saat reviewing pengajuan.
ALTER TABLE public.trade_in_requests
  ADD COLUMN IF NOT EXISTS estimate_status text,
  ADD COLUMN IF NOT EXISTS estimate_amount bigint,
  ADD COLUMN IF NOT EXISTS estimate_range_low bigint,
  ADD COLUMN IF NOT EXISTS estimate_range_high bigint,
  ADD COLUMN IF NOT EXISTS estimate_detail jsonb,
  ADD COLUMN IF NOT EXISTS battery_is_original boolean,
  ADD COLUMN IF NOT EXISTS physical_grade text,
  ADD COLUMN IF NOT EXISTS has_original_charger boolean,
  ADD COLUMN IF NOT EXISTS warranty_active boolean,
  ADD COLUMN IF NOT EXISTS bought_at_ivalora boolean,
  ADD COLUMN IF NOT EXISTS device_turns_on boolean;

CREATE OR REPLACE FUNCTION public.estimate_trade_in(p_input jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qc jsonb := coalesce(p_input -> 'qc', '{}'::jsonb);

  -- Kunci lookup dinormalisasi supaya "iPhone Xr" (master_products) dan
  -- "iPhone XR" (price master) dianggap seri yang sama.
  v_seri_norm text := lower(regexp_replace(coalesce(p_input ->> 'seri', ''), '[^a-zA-Z0-9]+', '', 'g'));
  v_storage_norm text := lower(regexp_replace(coalesce(p_input ->> 'storage', ''), '[^a-zA-Z0-9]+', '', 'g'));

  v_status_unit text := lower(btrim(coalesce(p_input ->> 'tipe', 'ibox')));
  v_tipe text := CASE WHEN v_status_unit = 'bc' THEN 'bc' ELSE 'ibox' END;

  v_menyala boolean := coalesce((p_input ->> 'menyala')::boolean, true);
  v_bat_ori boolean := coalesce((p_input ->> 'baterai_ori')::boolean, true);
  v_bh numeric := coalesce((p_input ->> 'bh')::numeric, 100);
  v_grade text := upper(btrim(coalesce(p_input ->> 'grade', 'A')));
  v_box boolean := coalesce((p_input ->> 'box')::boolean, true);
  v_charger boolean := coalesce((p_input ->> 'charger')::boolean, true);
  v_garansi boolean := coalesce((p_input ->> 'garansi')::boolean, false);
  v_beli_iva boolean := coalesce((p_input ->> 'beli_di_ivalora')::boolean, false);
  v_tukar boolean := coalesce((p_input ->> 'rencana_tukar_tukar')::boolean, false);

  v_rasio numeric := 0.8;
  v_rentang numeric := 0.05;
  v_batas numeric := 0.6;
  v_bonus_iva_param numeric := 200000;
  v_bonus_tt_param numeric := 300000;

  v_harga_dasar numeric;
  v_grade_ded numeric := 0;
  v_bat_price numeric;
  v_bat_pct numeric := 0;
  v_bat_ded numeric := 0;
  v_qc_ded numeric := 0;
  v_kel_ded numeric := 0;
  v_total_ded numeric := 0;
  v_persen numeric := 0;
  v_bonus_iva numeric := 0;
  v_bonus_tt numeric := 0;
  v_estimasi numeric := 0;
  v_bawah numeric := 0;
  v_atas numeric := 0;

  v_no_box numeric := 0;
  v_no_charger numeric := 0;
  v_warranty numeric := 0;

  v_status text;
  v_kode text;
  v_pesan text;
  v_mic_gagal boolean := false;
  v_missing_price boolean := false;
  v_manual_gagal boolean := false;
  v_terminate_gagal boolean := false;
  v_rincian jsonb := '{}'::jsonb;

  r record;
  v_gagal boolean;
  v_amount numeric;
BEGIN
  SELECT
    coalesce(max(value) FILTER (WHERE key = 'rasio_harga_trade_in'), 0.8),
    coalesce(max(value) FILTER (WHERE key = 'rentang_tampil'), 0.05),
    coalesce(max(value) FILTER (WHERE key = 'batas_pengurang'), 0.6),
    coalesce(max(value) FILTER (WHERE key = 'bonus_iva'), 200000),
    coalesce(max(value) FILTER (WHERE key = 'bonus_tradein'), 300000)
  INTO v_rasio, v_rentang, v_batas, v_bonus_iva_param, v_bonus_tt_param
  FROM trade_in_parameters;

  -- H6: harga ambil dasar. Override manual di price master menang dulu.
  SELECT coalesce(pm.trade_in_override, round(pm.harga_jual * v_rasio))
  INTO v_harga_dasar
  FROM trade_in_price_master pm
  WHERE lower(regexp_replace(pm.seri, '[^a-zA-Z0-9]+', '', 'g')) = v_seri_norm
    AND lower(regexp_replace(pm.storage, '[^a-zA-Z0-9]+', '', 'g')) = v_storage_norm
    AND pm.tipe = v_tipe
    AND pm.is_active
  LIMIT 1;

  -- H7: pengurang grade fisik
  SELECT g.deduction INTO v_grade_ded
  FROM trade_in_physical_grades g
  WHERE g.grade = v_grade;
  v_grade_ded := coalesce(v_grade_ded, 0);

  -- H8: pengurang baterai. Baterai original -> dikali persen menurut BH;
  -- non-ori -> potong harga baterai penuh. Tanpa harga seri -> nol.
  SELECT d.amount INTO v_bat_price
  FROM trade_in_deductions d
  WHERE lower(regexp_replace(d.seri, '[^a-zA-Z0-9]+', '', 'g')) = v_seri_norm
    AND d.part_key = 'battery';

  SELECT b.percent INTO v_bat_pct
  FROM trade_in_battery_bands b
  WHERE b.min_bh <= v_bh
  ORDER BY b.min_bh DESC
  LIMIT 1;
  v_bat_pct := coalesce(v_bat_pct, 0);

  IF v_bat_price IS NOT NULL THEN
    IF NOT v_bat_ori THEN
      v_bat_ded := v_bat_price;
    ELSE
      v_bat_ded := round(v_bat_price * v_bat_pct);
    END IF;
  END IF;

  -- H9: titik QC yang gagal. Kolom aksi & part_key mengikuti sheet
  -- 'Pemetaan QC' dan kolom B-N sheet 'Pengurang per Seri'.
  FOR r IN
    SELECT * FROM (VALUES
      ('lcd',            'PENGURANG', 'lcd'),
      ('battery',        'BATERAI',   'battery'),
      ('apple_id',       'TERMINATE', NULL),
      ('original_part',  'MANUAL',    NULL),
      ('firmware_modem', 'MANUAL',    NULL),
      ('face_id',        'PENGURANG', 'face_id'),
      ('nfc',            'PENGURANG', 'nfc'),
      ('lidar',          'MANUAL',    NULL),
      ('proximity',      'MANUAL',    NULL),
      ('camera_front',   'PENGURANG', 'kamera_depan'),
      ('camera_back',    'PENGURANG', 'kamera_belakang'),
      ('speaker_top',    'PENGURANG', 'speaker_atas'),
      ('speaker_bottom', 'PENGURANG', 'speaker_bawah'),
      ('mic',            'PENGURANG', 'mikrofon'),
      ('vibrate',        'PENGURANG', 'vibrate'),
      ('buttons',        'PENGURANG', 'tombol_fisik'),
      ('flash',          'MANUAL',    NULL),
      ('wifi_bt',        'PENGURANG', 'wifi_bt'),
      ('truetone',       'MANUAL',    NULL),
      ('gyroscope',      'MANUAL',    NULL),
      ('imei',           'TERMINATE', NULL),
      ('sim',            'MANUAL',    NULL),
      ('charging',       'PENGURANG', 'charging_port'),
      ('panic_log',      'MANUAL',    NULL)
    ) AS t(qc_key, action, part_key)
  LOOP
    v_gagal := coalesce((v_qc ->> r.qc_key)::boolean, false);
    CONTINUE WHEN NOT v_gagal;

    IF r.action = 'TERMINATE' THEN
      v_terminate_gagal := true;
    ELSIF r.action = 'MANUAL' THEN
      v_manual_gagal := true;
    ELSIF r.action = 'BATERAI' THEN
      -- Sudah ikut v_bat_ded (dihitung dari BH & status original).
      NULL;
    ELSE
      SELECT d.amount INTO v_amount
      FROM trade_in_deductions d
      WHERE lower(regexp_replace(d.seri, '[^a-zA-Z0-9]+', '', 'g')) = v_seri_norm
        AND d.part_key = r.part_key;

      IF v_amount IS NULL THEN
        v_missing_price := true;
      ELSIF NOT (r.qc_key = 'charging' AND v_mic_gagal) THEN
        -- Mikrofon dan charging port memakai part flex yang sama: kalau
        -- keduanya gagal, dihitung sekali (sudah termasuk mikrofon).
        v_qc_ded := v_qc_ded + v_amount;
        v_rincian := v_rincian || jsonb_build_object(r.qc_key, v_amount);
      END IF;
    END IF;

    IF r.qc_key = 'mic' THEN
      v_mic_gagal := true;
    END IF;
  END LOOP;

  -- H10: kelengkapan (box, charger) dan tambahan garansi
  SELECT
    coalesce(max(value) FILTER (WHERE key = 'no_box'), 0),
    coalesce(max(value) FILTER (WHERE key = 'no_charger'), 0),
    coalesce(max(value) FILTER (WHERE key = 'warranty_active'), 0)
  INTO v_no_box, v_no_charger, v_warranty
  FROM trade_in_completeness;

  v_kel_ded :=
      (CASE WHEN NOT v_box THEN v_no_box ELSE 0 END)
    + (CASE WHEN NOT v_charger THEN v_no_charger ELSE 0 END)
    - (CASE WHEN v_garansi THEN v_warranty ELSE 0 END);

  v_total_ded := v_grade_ded + v_bat_ded + v_qc_ded + v_kel_ded;

  -- H5: status hasil
  IF v_seri_norm = '' OR v_storage_norm = '' THEN
    v_status := 'Pilih seri dan storage';
    v_kode := 'belum_lengkap';
  ELSIF v_status_unit = 'inter' THEN
    v_status := 'TIDAK DITERIMA (unit inter)';
    v_kode := 'ditolak_inter';
  ELSIF v_terminate_gagal THEN
    v_status := 'TIDAK DITERIMA (iCloud/IMEI)';
    v_kode := 'ditolak_icloud_imei';
  ELSIF v_harga_dasar IS NULL THEN
    v_status := 'Harga dasar belum ada';
    v_kode := 'harga_dasar_tidak_ada';
  ELSIF NOT v_menyala
     OR v_manual_gagal
     OR v_missing_price
     OR (v_bat_price IS NULL AND (NOT v_bat_ori OR v_bh < 90)) THEN
    v_status := 'ADMIN HUBUNGI MANUAL';
    v_kode := 'manual';
  ELSIF v_total_ded > v_batas * v_harga_dasar THEN
    v_status := 'ADMIN HUBUNGI MANUAL (pengurang melebihi batas)';
    v_kode := 'manual_batas';
  ELSE
    v_status := 'Estimasi otomatis';
    v_kode := 'estimasi';
  END IF;

  -- H13-H17: bonus + estimasi + rentang tampil
  v_bonus_iva := CASE WHEN v_beli_iva THEN v_bonus_iva_param ELSE 0 END;
  v_bonus_tt := CASE WHEN v_tukar THEN v_bonus_tt_param ELSE 0 END;

  IF v_kode = 'estimasi' THEN
    v_estimasi := greatest(v_harga_dasar - v_total_ded + v_bonus_iva + v_bonus_tt, 0);
    v_bawah := v_estimasi * (1 - v_rentang);
    v_atas := v_estimasi * (1 + v_rentang);
    v_persen := v_total_ded / v_harga_dasar;
  END IF;

  -- H19: pesan untuk customer. Pakai H15 (ESTIMASI HARGA AMBIL termasuk bonus),
  -- bukan H16/H17 yang berupa rentang.
  IF v_kode = 'estimasi' THEN
    v_pesan := 'Estimasi harga ambil Rp ' || trim(to_char(v_estimasi, 'FM999,999,999,999'))
      || '. Harga final setelah pengecekan fisik oleh tim Ivalora.';
  ELSIF v_kode LIKE 'ditolak%' THEN
    v_pesan := 'Maaf, unit ini belum dapat kami terima.';
  ELSE
    v_pesan := 'Admin Ivalora akan menghubungi untuk penawaran manual.';
  END IF;

  RETURN jsonb_build_object(
    'status', v_status,
    'kode', v_kode,
    'pesan', v_pesan,
    'harga_dasar', v_harga_dasar,
    'pengurang_fisik', v_grade_ded,
    'pengurang_baterai', v_bat_ded,
    'pengurang_qc', v_qc_ded,
    'pengurang_kelengkapan', v_kel_ded,
    'total_pengurang', v_total_ded,
    'persen_pengurang', v_persen,
    'bonus_iva', v_bonus_iva,
    'bonus_tradein', v_bonus_tt,
    'estimasi', CASE WHEN v_kode = 'estimasi' THEN v_estimasi END,
    'rentang_bawah', CASE WHEN v_kode = 'estimasi' THEN v_bawah END,
    'rentang_atas', CASE WHEN v_kode = 'estimasi' THEN v_atas END,
    'rincian_qc', v_rincian
  );
END;
$$;

REVOKE ALL ON FUNCTION public.estimate_trade_in(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.estimate_trade_in(jsonb) TO authenticated, service_role;
