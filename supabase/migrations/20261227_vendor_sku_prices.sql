-- ============================================================
-- Per-vendor wholesale price sheets
-- Private tables. Service-role only. Zero public read policies.
-- Vendor wholesale costs, supplier names, and mappings never leave
-- authenticated admin routes. Importing a sheet does not publish
-- customer retail pricing.
-- ============================================================

-- Accent Wire is a second wire supplier. Seed by name only; no personal emails.
INSERT INTO vendors (name, contact_name, payment_terms, active, notes)
SELECT
  'Accent Wire',
  'Leigh Ann Moore',
  'Net 15',
  true,
  'Wire supplier. Price sheets are imported as private vendor costs.'
WHERE NOT EXISTS (
  SELECT 1 FROM vendors WHERE lower(name) = lower('Accent Wire')
);

UPDATE vendors
SET contact_name = COALESCE(NULLIF(contact_name, ''), 'Amanda Darnold'),
    updated_at = now()
WHERE lower(name) = lower('American Baling Products')
  AND (contact_name IS NULL OR contact_name = '');

CREATE TABLE IF NOT EXISTS vendor_price_import_batches (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id         UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  source_filename   TEXT,
  source_kind       TEXT NOT NULL DEFAULT 'admin_upload'
                      CHECK (source_kind IN ('admin_upload', 'email', 'magic_link')),
  effective_date    DATE,
  expires_at        DATE,
  notes             TEXT,
  mapping           JSONB NOT NULL DEFAULT '{}'::jsonb,
  row_count         INTEGER NOT NULL DEFAULT 0,
  warning_count     INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft', 'active', 'archived')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_price_import_batches_vendor
  ON vendor_price_import_batches (vendor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS vendor_price_mappings (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id         UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  name              TEXT NOT NULL DEFAULT 'default',
  mapping           JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, name)
);

CREATE TABLE IF NOT EXISTS vendor_sku_prices (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id               UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  import_batch_id         UUID REFERENCES vendor_price_import_batches(id) ON DELETE SET NULL,
  vendor_code             TEXT,
  raw_description         TEXT,
  catalog_sku             TEXT,
  product_type            TEXT NOT NULL DEFAULT 'other'
                            CHECK (product_type IN ('single_loop_bale_tie', 'box_wire', 'stand_wire', 'auto_tie', 'other')),
  finish                  TEXT NOT NULL DEFAULT 'unknown'
                            CHECK (finish IN ('galvanized', 'black_annealed', 'bright', 'high_tensile', 'unknown')),
  gauge                   NUMERIC,
  length_ft               NUMERIC,
  pieces_per_bundle       INTEGER,
  weight_lb               NUMERIC,
  bundles_per_pallet      INTEGER,
  original_price          NUMERIC NOT NULL,
  original_unit           TEXT NOT NULL
                            CHECK (original_unit IN ('/bndl', '/box', '/lb', '/cwt', '/pallet', '/spool')),
  quantity_tier           TEXT NOT NULL DEFAULT 'any'
                            CHECK (quantity_tier IN ('full_pallet', 'under_pallet', 'box', 'any')),
  normalized_price_per_lb NUMERIC,
  freight_terms           TEXT,
  moq                     TEXT,
  effective_date          DATE,
  expires_at              DATE,
  source_filename         TEXT,
  status                  TEXT NOT NULL DEFAULT 'draft'
                            CHECK (status IN ('draft', 'active', 'archived')),
  warnings                JSONB NOT NULL DEFAULT '[]'::jsonb,
  suggested_fields        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_sku_prices_vendor_status
  ON vendor_sku_prices (vendor_id, status, effective_date DESC);
CREATE INDEX IF NOT EXISTS idx_vendor_sku_prices_catalog
  ON vendor_sku_prices (catalog_sku);
CREATE INDEX IF NOT EXISTS idx_vendor_sku_prices_batch
  ON vendor_sku_prices (import_batch_id);
CREATE INDEX IF NOT EXISTS idx_vendor_sku_prices_specs
  ON vendor_sku_prices (product_type, gauge, length_ft, pieces_per_bundle, finish);

ALTER TABLE vendor_price_submissions
  ADD COLUMN IF NOT EXISTS parsed_line_items JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE vendor_price_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_price_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_sku_prices ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE vendor_price_import_batches FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE vendor_price_mappings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE vendor_sku_prices FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE vendor_price_import_batches TO service_role;
GRANT ALL ON TABLE vendor_price_mappings TO service_role;
GRANT ALL ON TABLE vendor_sku_prices TO service_role;

COMMENT ON TABLE vendor_price_import_batches IS
  'Private vendor price-sheet import batches. Service-role only. Never expose publicly.';
COMMENT ON TABLE vendor_price_mappings IS
  'Saved per-vendor spreadsheet column mappings. Service-role only.';
COMMENT ON TABLE vendor_sku_prices IS
  'Private per-vendor wholesale SKU costs. Never expose vendor names or costs on public pages or APIs.';
