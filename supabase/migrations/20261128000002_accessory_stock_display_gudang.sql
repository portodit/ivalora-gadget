-- ============================================================
-- IVALORA — stok aksesoris dibelah: Stok Display + Stok Gudang
--
-- Model bisnis:
--   - Barang baru masuk            → gudang  +n
--   - Tarik ke display (restock)   → display +n, gudang -n
--   - Penjualan (POS / bonus)       → display -n dulu, sisanya dari gudang
--
-- Tiap pergerakan disimpan di accessory_stock_ledger dengan kolom
-- stock_area, jadi riwayat mutasi tetap utuh.
--
-- Sekalian memperbaiki bug: tabel accessory_stock_ledger tidak punya
-- kolom unit_price, padahal kode aplikasi menulis & membacanya
-- (StockProductsPage, TambahStokPage, AksesorisDetailPage, POSPage).
-- Akibatnya "tambah stok aksesoris" dari UI selalu gagal.
-- ============================================================

-- ── 1. Kolom baru di ledger ───────────────────────────────────

ALTER TABLE public.accessory_stock_ledger
  ADD COLUMN IF NOT EXISTS unit_price BIGINT;

ALTER TABLE public.accessory_stock_ledger
  ADD COLUMN IF NOT EXISTS stock_area TEXT NOT NULL DEFAULT 'gudang';

ALTER TABLE public.accessory_stock_ledger
  DROP CONSTRAINT IF EXISTS accessory_stock_ledger_stock_area_check;

ALTER TABLE public.accessory_stock_ledger
  ADD CONSTRAINT accessory_stock_ledger_stock_area_check
  CHECK (stock_area IN ('display', 'gudang'));

CREATE INDEX IF NOT EXISTS idx_accessory_stock_ledger_area
  ON public.accessory_stock_ledger(master_product_id, stock_area);

-- ── 2. View ringkasan: qty_display + qty_gudang + total ─────────
-- Catatan: filter HAVING qty_remaining > 0 dihapus. Sebelumnya aksesoris
-- yang isinya 0 tidak pernah tampil, dan aksesoris yang stoknya ada di
-- gudang tapi display-nya 0 ikut hilang — padahal justru itu yang
-- perlu "tarik ke display".
--
-- CREATE OR REPLACE VIEW tidak boleh mengubah nama/urutan kolom yang
-- sudah ada, jadi qty_display & qty_gudang ditambahkan di belakang.

CREATE OR REPLACE VIEW public.accessory_stock_summary AS
SELECT
  mp.id                                AS master_product_id,
  mp.series                            AS name,
  mp.category                          AS category,
  COALESCE(SUM(asl.qty), 0)::bigint    AS qty_remaining,
  COALESCE(SUM(asl.qty) FILTER (WHERE asl.stock_area = 'display'), 0)::bigint AS qty_display,
  COALESCE(SUM(asl.qty) FILTER (WHERE asl.stock_area = 'gudang'),  0)::bigint AS qty_gudang
FROM public.master_products mp
LEFT JOIN public.accessory_stock_ledger asl
  ON asl.master_product_id = mp.id
WHERE mp.category = 'accessory'
  AND mp.is_active = true
GROUP BY mp.id, mp.series, mp.category;

-- ── 3. Fungsi-fungsi aturan main ───────────────────────────────
-- Semua aturan display/gudang hidup di DB supaya POS, bonus, dan
-- pembatalan transaksi memakai logika yang sama. Advisory lock
-- mencegah dua kasir membebani stok aksesoris yang sama.

-- 3a. Barang masuk → gudang.
CREATE OR REPLACE FUNCTION public.add_accessory_stock(
  p_master_product_id UUID,
  p_qty               INTEGER,
  p_unit_price        BIGINT DEFAULT NULL,
  p_supplier_id       UUID   DEFAULT NULL,
  p_notes             TEXT   DEFAULT NULL,
  p_transaction_date  DATE   DEFAULT CURRENT_DATE,
  p_created_by        UUID   DEFAULT NULL
)
RETURNS TABLE (qty_display BIGINT, qty_gudang BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_display BIGINT := 0;
  v_gudang  BIGINT := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_master_product_id::text));

  SELECT COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'display'), 0),
         COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'gudang'),  0)
    INTO v_display, v_gudang
    FROM public.accessory_stock_ledger l
   WHERE l.master_product_id = p_master_product_id;

  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Jumlah stok harus lebih dari 0' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.accessory_stock_ledger (
    master_product_id, transaction_date, qty, movement_type,
    reference_id, supplier_id, notes, created_by, unit_price, stock_area
  ) VALUES (
    p_master_product_id, p_transaction_date, p_qty, 'purchase',
    NULL, p_supplier_id, p_notes, p_created_by, p_unit_price, 'gudang'
  );

  RETURN QUERY SELECT v_display, v_gudang + p_qty;
END;
$$;

-- 3b. Tarik dari gudang ke display (total tidak berubah).
CREATE OR REPLACE FUNCTION public.move_accessory_to_display(
  p_master_product_id UUID,
  p_qty               INTEGER,
  p_notes             TEXT   DEFAULT NULL,
  p_transaction_date  DATE   DEFAULT CURRENT_DATE,
  p_created_by        UUID   DEFAULT NULL
)
RETURNS TABLE (qty_display BIGINT, qty_gudang BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_display BIGINT := 0;
  v_gudang  BIGINT := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_master_product_id::text));

  SELECT COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'display'), 0),
         COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'gudang'),  0)
    INTO v_display, v_gudang
    FROM public.accessory_stock_ledger l
   WHERE l.master_product_id = p_master_product_id;

  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Jumlah yang ditarik harus lebih dari 0' USING ERRCODE = 'check_violation';
  END IF;

  IF v_gudang < p_qty THEN
    RAISE EXCEPTION 'Stok gudang tidak cukup: gudang %, diminta %', v_gudang, p_qty
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.accessory_stock_ledger (
    master_product_id, transaction_date, qty, movement_type,
    reference_id, notes, created_by, stock_area
  ) VALUES (
    p_master_product_id, p_transaction_date, p_qty, 'display_restock',
    NULL, p_notes, p_created_by, 'display'
  );

  INSERT INTO public.accessory_stock_ledger (
    master_product_id, transaction_date, qty, movement_type,
    reference_id, notes, created_by, stock_area
  ) VALUES (
    p_master_product_id, p_transaction_date, -p_qty, 'display_restock',
    NULL, p_notes, p_created_by, 'gudang'
  );

  RETURN QUERY SELECT v_display + p_qty, v_gudang - p_qty;
END;
$$;

-- 3c. Penjualan: display dulu, sisanya dari gudang.
CREATE OR REPLACE FUNCTION public.deduct_accessory_stock(
  p_master_product_id UUID,
  p_qty               INTEGER,
  p_movement_type     TEXT,
  p_reference_id      UUID   DEFAULT NULL,
  p_unit_price        BIGINT DEFAULT NULL,
  p_notes             TEXT   DEFAULT NULL,
  p_transaction_date  DATE   DEFAULT CURRENT_DATE,
  p_created_by        UUID   DEFAULT NULL
)
RETURNS TABLE (qty_display BIGINT, qty_gudang BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_display BIGINT := 0;
  v_gudang  BIGINT := 0;
  v_from_display INTEGER := 0;
  v_from_gudang  INTEGER := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_master_product_id::text));

  SELECT COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'display'), 0),
         COALESCE(SUM(l.qty) FILTER (WHERE l.stock_area = 'gudang'),  0)
    INTO v_display, v_gudang
    FROM public.accessory_stock_ledger l
   WHERE l.master_product_id = p_master_product_id;

  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Jumlah harus lebih dari 0' USING ERRCODE = 'check_violation';
  END IF;

  IF (v_display + v_gudang) < p_qty THEN
    RAISE EXCEPTION 'Stok aksesoris tidak cukup: display %, gudang %, diminta %',
      v_display, v_gudang, p_qty USING ERRCODE = 'check_violation';
  END IF;

  -- Display dulu; sisa diambil dari gudang.
  v_from_display := LEAST(GREATEST(v_display, 0)::INTEGER, p_qty);
  v_from_gudang  := p_qty - v_from_display;

  IF v_from_display > 0 THEN
    INSERT INTO public.accessory_stock_ledger (
      master_product_id, transaction_date, qty, movement_type,
      reference_id, unit_price, notes, created_by, stock_area
    ) VALUES (
      p_master_product_id, p_transaction_date, -v_from_display, p_movement_type,
      p_reference_id, p_unit_price, p_notes, p_created_by, 'display'
    );
  END IF;

  IF v_from_gudang > 0 THEN
    INSERT INTO public.accessory_stock_ledger (
      master_product_id, transaction_date, qty, movement_type,
      reference_id, unit_price, notes, created_by, stock_area
    ) VALUES (
      p_master_product_id, p_transaction_date, -v_from_gudang, p_movement_type,
      p_reference_id, p_unit_price, p_notes, p_created_by, 'gudang'
    );
  END IF;

  RETURN QUERY SELECT v_display - v_from_display, v_gudang - v_from_gudang;
END;
$$;

-- 3d. Batalkan transaksi: kembalikan stok ke area yang sama dengan
--     penjualan aslinya (display kembali ke display, gudang ke gudang).
CREATE OR REPLACE FUNCTION public.restore_accessory_stock(
  p_reference_id     UUID,
  p_transaction_date DATE DEFAULT CURRENT_DATE,
  p_created_by       UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r        RECORD;
  v_count  INTEGER := 0;
BEGIN
  FOR r IN
    SELECT l.master_product_id, l.qty, l.stock_area, l.unit_price
      FROM public.accessory_stock_ledger l
     WHERE l.reference_id = p_reference_id
       AND l.qty < 0
       AND l.movement_type IN ('direct_sale', 'bonus_sale')
  LOOP
    PERFORM pg_advisory_xact_lock(hashtext(r.master_product_id::text));

    INSERT INTO public.accessory_stock_ledger (
      master_product_id, transaction_date, qty, movement_type,
      reference_id, unit_price, notes, created_by, stock_area
    ) VALUES (
      r.master_product_id, p_transaction_date, -r.qty, 'adjustment',
      p_reference_id, r.unit_price,
      'Stok dikembalikan karena transaksi dibatalkan', p_created_by, r.stock_area
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- ── 4. Hak akses fungsi ────────────────────────────────────────
REVOKE ALL ON FUNCTION public.add_accessory_stock(UUID, INTEGER, BIGINT, UUID, TEXT, DATE, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.move_accessory_to_display(UUID, INTEGER, TEXT, DATE, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.deduct_accessory_stock(UUID, INTEGER, TEXT, UUID, BIGINT, TEXT, DATE, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.restore_accessory_stock(UUID, DATE, UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.add_accessory_stock(UUID, INTEGER, BIGINT, UUID, TEXT, DATE, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.move_accessory_to_display(UUID, INTEGER, TEXT, DATE, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.deduct_accessory_stock(UUID, INTEGER, TEXT, UUID, BIGINT, TEXT, DATE, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_accessory_stock(UUID, DATE, UUID) TO authenticated;
