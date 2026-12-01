# [MUST-READ] — Schema Baru: Bonus Items, Bonus Rules, Accessory Stock Ledger

**Tipe:** Schema Migration + RLS + Types Update  
**Dibuat:** 2026-04-04  
**Prioritas:** Tinggi — halaman `/admin/katalog/bonus` saat ini broken karena schema mismatch  
**Dikerjakan oleh Replit setelah ini:** UI Kanban bonus + tab stok aksesoris

---

## RINGKASAN TINDAKAN YANG DIPERLUKAN

1. **Drop** tabel `bonus_products`, ganti dengan `bonus_items` (schema baru, kolom beda)
2. **Create** tabel `bonus_rules` (pengaturan bonus per kategori / per SKU)
3. **Create** tabel `accessory_stock_ledger` (ledger stok masuk/keluar aksesoris)
4. **Create** view `accessory_stock_summary` (qty sisa per SKU, auto filter qty > 0)
5. **Insert** master products: 3 SKU adaptor baru (category = `accessory`)
6. **Insert** seed data bonus_items: 6 item non-tracked + 3 adaptor tracked
7. **Update** `types.ts` agar reflect semua tabel/view baru

---

## 1. GANTI TABEL `bonus_products` → `bonus_items`

### 1a. Drop tabel lama

```sql
DROP TABLE IF EXISTS public.bonus_products CASCADE;
```

### 1b. Buat tabel `bonus_items`

```sql
CREATE TABLE public.bonus_items (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT        NOT NULL,
  description       TEXT,
  icon              TEXT,                             -- URL gambar atau emoji
  sort_order        INTEGER     NOT NULL DEFAULT 0,
  is_active         BOOLEAN     NOT NULL DEFAULT true,
  track_stock       BOOLEAN     NOT NULL DEFAULT false, -- true = diperhitungkan stok
  master_product_id UUID        REFERENCES public.master_products(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.bonus_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth read bonus_items"
  ON public.bonus_items FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "SuperAdmin manage bonus_items"
  ON public.bonus_items FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
```

---

## 2. BUAT TABEL `bonus_rules`

Mengatur bonus mana yang diberikan untuk setiap kategori produk atau per-SKU.

```sql
CREATE TABLE public.bonus_rules (
  id                UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  bonus_item_id     UUID    NOT NULL REFERENCES public.bonus_items(id) ON DELETE CASCADE,
  scope_type        TEXT    NOT NULL CHECK (scope_type IN ('category', 'sku')),
  category          TEXT,           -- diisi jika scope_type = 'category' (e.g. 'iphone')
  master_product_id UUID    REFERENCES public.master_products(id) ON DELETE CASCADE,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Validasi: category XOR master_product_id sesuai scope_type
  CONSTRAINT check_scope CHECK (
    (scope_type = 'category' AND category IS NOT NULL AND master_product_id IS NULL)
    OR
    (scope_type = 'sku' AND master_product_id IS NOT NULL AND category IS NULL)
  ),

  -- Satu bonus hanya bisa 1x per kategori / per SKU
  UNIQUE (bonus_item_id, category),
  UNIQUE (bonus_item_id, master_product_id)
);

-- RLS
ALTER TABLE public.bonus_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth read bonus_rules"
  ON public.bonus_rules FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "SuperAdmin manage bonus_rules"
  ON public.bonus_rules FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
```

**Catatan logika resolusi di POS:**
1. Cek per-SKU (`scope_type = 'sku'`, `master_product_id = [id produk]`) → gunakan ini jika ada
2. Jika tidak ada per-SKU → cek kategori (`scope_type = 'category'`, `category = [kategori produk]`)
3. Jika keduanya tidak ada → tidak ada bonus

---

## 3. BUAT TABEL `accessory_stock_ledger`

Ledger masuk/keluar stok untuk aksesoris berbasis qty (bukan IMEI).

```sql
CREATE TABLE public.accessory_stock_ledger (
  id                UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  master_product_id UUID    NOT NULL REFERENCES public.master_products(id) ON DELETE RESTRICT,
  transaction_date  DATE    NOT NULL DEFAULT CURRENT_DATE,
  qty               INTEGER NOT NULL,   -- positif = masuk, negatif = keluar
  movement_type     TEXT    NOT NULL CHECK (movement_type IN (
                      'purchase',     -- beli dari supplier (masuk)
                      'bonus_sale',   -- keluar sebagai bonus di POS
                      'direct_sale',  -- keluar sebagai penjualan terpisah
                      'adjustment'    -- koreksi manual
                    )),
  reference_id      UUID,              -- FK ke sale_order_id / purchase_id (opsional)
  supplier_id       UUID    REFERENCES public.suppliers(id) ON DELETE SET NULL,
  notes             TEXT,
  created_by        UUID    REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.accessory_stock_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth read accessory_stock_ledger"
  ON public.accessory_stock_ledger FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Auth insert accessory_stock_ledger"
  ON public.accessory_stock_ledger FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "SuperAdmin manage accessory_stock_ledger"
  ON public.accessory_stock_ledger FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
```

---

## 4. BUAT VIEW `accessory_stock_summary`

View ini otomatis menyembunyikan item dengan stok 0 atau negatif.

```sql
CREATE OR REPLACE VIEW public.accessory_stock_summary AS
SELECT
  mp.id             AS master_product_id,
  mp.series         AS name,
  mp.category,
  COALESCE(SUM(asl.qty), 0) AS qty_remaining
FROM public.master_products mp
LEFT JOIN public.accessory_stock_ledger asl
  ON asl.master_product_id = mp.id
WHERE mp.category = 'accessory'
  AND mp.is_active = true
GROUP BY mp.id, mp.series, mp.category
HAVING COALESCE(SUM(asl.qty), 0) > 0;
```

---

## 5. SEED: MASTER PRODUCTS — 3 SKU ADAPTOR BARU

```sql
INSERT INTO public.master_products (category, series, warranty_type, is_active)
VALUES
  ('accessory', 'U1me Adaptor + Cable MFI',  'resmi', true),
  ('accessory', 'UGREEN Adaptor MFI 20W',    'resmi', true),
  ('accessory', 'U1me Adaptor MFI 20W GaN',  'resmi', true)
ON CONFLICT DO NOTHING;
```

---

## 6. SEED: BONUS ITEMS (9 ITEM TOTAL)

```sql
-- 6 item bonus tidak track stok
INSERT INTO public.bonus_items (name, sort_order, is_active, track_stock)
VALUES
  ('Sinyal Permanen',      1, true, false),
  ('Softcase',             2, true, false),
  ('Temperglass',          3, true, false),
  ('Asuransi Pengiriman',  4, true, false),
  ('Garansi Unit 30 Hari', 5, true, false),
  ('Extra Bubble Wrap',    6, true, false);

-- 3 item adaptor — track stok, FK ke master_products
INSERT INTO public.bonus_items (name, sort_order, is_active, track_stock, master_product_id)
SELECT 'U1me Adaptor + Cable MFI', 7, true, true, id
FROM public.master_products WHERE series = 'U1me Adaptor + Cable MFI' LIMIT 1;

INSERT INTO public.bonus_items (name, sort_order, is_active, track_stock, master_product_id)
SELECT 'UGREEN Adaptor MFI 20W', 8, true, true, id
FROM public.master_products WHERE series = 'UGREEN Adaptor MFI 20W' LIMIT 1;

INSERT INTO public.bonus_items (name, sort_order, is_active, track_stock, master_product_id)
SELECT 'U1me Adaptor MFI 20W GaN', 9, true, true, id
FROM public.master_products WHERE series = 'U1me Adaptor MFI 20W GaN' LIMIT 1;
```

---

## 7. UPDATE `types.ts`

Setelah semua tabel dibuat, update `src/integrations/supabase/types.ts` agar reflect:
- Hapus blok `bonus_products`
- Tambah blok `bonus_items` (id, name, description, icon, sort_order, is_active, track_stock, master_product_id, created_at)
- Tambah blok `bonus_rules` (id, bonus_item_id, scope_type, category, master_product_id, sort_order, is_active, created_at)
- Tambah blok `accessory_stock_ledger` (id, master_product_id, transaction_date, qty, movement_type, reference_id, supplier_id, notes, created_by, created_at)
- Tambah view `accessory_stock_summary` (master_product_id, name, category, qty_remaining)

---

## REFERENSI FILE KODE YANG PERLU DIUPDATE (DIKERJAKAN REPLIT)

Setelah Replit selesai dengan DB, Replit akan update file-file berikut:

| File | Perubahan |
|---|---|
| `src/pages/admin/katalog/BonusProductsPage.tsx` | Full redesign → Kanban 2 kolom + tab "Pengaturan per Produk" |
| `src/pages/admin/katalog/KatalogFormPage.tsx` | Ganti referensi `bonus_products` → `bonus_items` |
| `src/pages/admin/katalog/KatalogPage.tsx` | Ganti referensi `bonus_products` → `bonus_items` |
| `src/pages/admin/produk/StockProductsPage.tsx` | Tambah tab "Aksesoris" dengan ledger view |

---

## VERIFIKASI SETELAH SELESAI

```sql
-- Cek tabel baru ada
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('bonus_items', 'bonus_rules', 'accessory_stock_ledger');

-- Cek view ada
SELECT table_name FROM information_schema.views
WHERE table_schema = 'public' AND table_name = 'accessory_stock_summary';

-- Cek seed data bonus
SELECT name, track_stock, master_product_id FROM public.bonus_items ORDER BY sort_order;

-- Cek seed adaptor di master_products
SELECT id, series, category FROM public.master_products WHERE category = 'accessory';
```
