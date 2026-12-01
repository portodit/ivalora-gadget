-- Migration: Add indexes for catalog pages performance optimization
-- Target: speed up /admin/katalog and /admin/katalog/edit pages

-- ══ stock_units indexes ════════════════════════════════════════════════════════

-- Primary index: stock_status (most queries filter by this)
CREATE INDEX IF NOT EXISTS idx_stock_units_stock_status ON public.stock_units(stock_status);

-- Branch filter + stock status (most common query pattern)
CREATE INDEX IF NOT EXISTS idx_stock_units_branch_status ON public.stock_units(branch_id, stock_status);

-- Product + stock status (variant count in edit form)
CREATE INDEX IF NOT EXISTS idx_stock_units_product_status ON public.stock_units(product_id, stock_status);

-- All three combined: best for KatalogPage stock aggregation
CREATE INDEX IF NOT EXISTS idx_stock_units_branch_product_status ON public.stock_units(branch_id, product_id, stock_status);

-- Include selling_price and condition_status for aggregate queries (covering index)
CREATE INDEX IF NOT EXISTS idx_stock_units_branch_product_status_covering
  ON public.stock_units(branch_id, product_id, stock_status)
  INCLUDE (selling_price, condition_status);

-- ══ master_products indexes ══════════════════════════════════════════════════════

-- Active + category filter
CREATE INDEX IF NOT EXISTS idx_master_products_active_category ON public.master_products(is_active, category);

-- Series + warranty_type (grouping for catalog)
CREATE INDEX IF NOT EXISTS idx_master_products_series_warranty ON public.master_products(series, warranty_type);

-- Active + deleted_at (soft delete filter)
CREATE INDEX IF NOT EXISTS idx_master_products_active_notdeleted ON public.master_products(is_active) WHERE deleted_at IS NULL;

-- ══ catalog_products indexes ══════════════════════════════════════════════════════

-- catalog_status + display_name (list view)
CREATE INDEX IF NOT EXISTS idx_catalog_products_status_name ON public.catalog_products(catalog_status, display_name);

-- Series + warranty_type (edit form group matching)
CREATE INDEX IF NOT EXISTS idx_catalog_products_series_warranty ON public.catalog_products(catalog_series, catalog_warranty_type);

-- ══ ANALYZE to update query planner statistics ══════════════════════════════════
ANALYZE public.stock_units;
ANALYZE public.master_products;
ANALYZE public.catalog_products;
