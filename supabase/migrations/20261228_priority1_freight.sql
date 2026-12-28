-- ============================================================
-- Priority1 v2 LTL freight foundation
-- Packaging specs, destination accessorials, and shadow-quote log.
-- Private / service-role only. Live quoting stays off until
-- PRIORITY1_API_KEY is configured and mill pallet specs are verified.
-- Unverified dimensions, tare, freight class, and NMFC stay NULL.
-- ============================================================

CREATE TABLE IF NOT EXISTS wire_packaging_specs (
  family              TEXT PRIMARY KEY
                        CHECK (family IN (
                          'single_loop_coiled_pallet',
                          'single_loop_partial',
                          'single_loop_straight',
                          'double_loop_coiled_pallet',
                          'box_wire_pallet',
                          'stump_wire_pallet'
                        )),
  pallet_length_in    NUMERIC,
  pallet_width_in     NUMERIC,
  pallet_height_in    NUMERIC,
  pallet_tare_lb      NUMERIC,
  units_per_pallet    INTEGER,
  packaging_type      TEXT,
  freight_class       TEXT,
  nmfc_item_code      TEXT,
  nmfc_sub_code       TEXT,
  is_stackable        BOOLEAN NOT NULL DEFAULT false,
  verified            BOOLEAN NOT NULL DEFAULT false,
  notes               TEXT,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO wire_packaging_specs (
  family, pallet_length_in, pallet_width_in, pallet_height_in, pallet_tare_lb,
  units_per_pallet, packaging_type, freight_class, nmfc_item_code, nmfc_sub_code,
  is_stackable, verified, notes
) VALUES
  (
    'single_loop_coiled_pallet',
    NULL, NULL, NULL, NULL, NULL, 'Pallet', NULL, NULL, NULL, false, false,
    'Full gaylord of coiled/rolled single-loop bundles on a standard pallet. Mill pallet dimensions, tare, freight class, and NMFC are unverified.'
  ),
  (
    'single_loop_partial',
    NULL, NULL, NULL, NULL, NULL, 'Pallet', NULL, NULL, NULL, false, false,
    'Partial single-loop bundle orders below a full gaylord. Pallet dimensions, tare, freight class, and NMFC are unverified.'
  ),
  (
    'single_loop_straight',
    NULL, NULL, NULL, NULL, NULL, 'Pallet', NULL, NULL, NULL, false, false,
    '15 ga 500-count straight-bundle SKUs 715GV500, 815GV500, 915GV500, and 1015GV500. Own product family; mill pack specs are unverified.'
  ),
  (
    'double_loop_coiled_pallet',
    NULL, NULL, NULL, NULL, NULL, 'Pallet', NULL, NULL, NULL, false, false,
    'Double-loop bale ties ship coiled on standard pallets. Catalog does not currently stock double-loop; mill pack specs are unverified.'
  ),
  (
    'box_wire_pallet',
    NULL, NULL, NULL, NULL, NULL, 'Pallet', NULL, NULL, NULL, false, false,
    '100 lb box wire palletized for LTL. Units per pallet, dimensions, tare, freight class, and NMFC are unverified.'
  ),
  (
    'stump_wire_pallet',
    NULL, NULL, NULL, NULL, NULL, 'Pallet', NULL, NULL, NULL, false, false,
    'Stump / carrier wire ~1,800 lb spools. Pallet dimensions, tare, freight class, and NMFC are unverified.'
  )
ON CONFLICT (family) DO NOTHING;

ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS residential_delivery BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS limited_access BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS delivery_appointment BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS inside_delivery BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS priority1_freight_quotes (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           UUID REFERENCES wire_orders(id) ON DELETE CASCADE,
  vendor_id          UUID REFERENCES vendors(id) ON DELETE SET NULL,
  origin_zip         TEXT,
  destination_zip    TEXT,
  request_payload    JSONB,
  response_payload   JSONB,
  lowest_rate_cents  INTEGER,
  selected_carrier   TEXT,
  transit_days       INTEGER,
  quote_id           TEXT,
  error_message      TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_priority1_freight_quotes_order
  ON priority1_freight_quotes (order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_priority1_freight_quotes_vendor
  ON priority1_freight_quotes (vendor_id, created_at DESC);

ALTER TABLE wire_packaging_specs ENABLE ROW LEVEL SECURITY;
ALTER TABLE priority1_freight_quotes ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE wire_packaging_specs TO service_role;
GRANT ALL ON TABLE priority1_freight_quotes TO service_role;
