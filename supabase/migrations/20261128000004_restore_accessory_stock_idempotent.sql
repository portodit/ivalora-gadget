-- Restore stok aksesoris harus idempoten.
--
-- restore_accessory_stock mencari baris ledger negatif (direct_sale/bonus_sale)
-- untuk sebuah referensi. Baris negatif itu tidak pernah dihapus, jadi memanggil
-- fungsi dua kali untuk transaksi yang sama akan mengembalikan stok dua kali.
--
-- Transaksi yang sudah dibatalkan tidak lagi berstatus 'pending', jadi update
-- status di frontend tidak lagi cocok — padahal PostgREST tidak menganggap
-- "0 baris terpengaruh" sebagai error, sehingga restore tetap terpanggil.
--
-- Fix: kalau sudah ada baris adjustment untuk referensi yang sama, jangan
-- kembalikan lagi.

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
  IF EXISTS (
    SELECT 1
      FROM public.accessory_stock_ledger l
     WHERE l.reference_id = p_reference_id
       AND l.movement_type = 'adjustment'
       AND l.notes = 'Stok dikembalikan karena transaksi dibatalkan'
  ) THEN
    RETURN 0;
  END IF;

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

REVOKE ALL ON FUNCTION public.restore_accessory_stock(UUID, DATE, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_accessory_stock(UUID, DATE, UUID) TO authenticated;
