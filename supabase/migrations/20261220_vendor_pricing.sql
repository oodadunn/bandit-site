-- ============================================================
-- Vendor Pricing Update Engine
-- Private tables. Service-role only. Zero public read policies.
-- Vendor costs, vendor names, and margins never leave the server.
-- ============================================================

CREATE TABLE IF NOT EXISTS vendor_pricing_profiles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_name     TEXT NOT NULL,
  contact_name    TEXT,
  allowed_emails  TEXT[] NOT NULL DEFAULT '{}',
  active          BOOLEAN NOT NULL DEFAULT true,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_pricing_profiles_active
  ON vendor_pricing_profiles (active);

CREATE TABLE IF NOT EXISTS vendor_price_submissions (
  id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id                     UUID REFERENCES vendor_pricing_profiles(id) ON DELETE SET NULL,
  source                        TEXT NOT NULL CHECK (source IN ('email', 'magic_link', 'admin')),
  sender_email                  TEXT,
  effective_date                DATE,
  raw_subject                   TEXT,
  raw_text                      TEXT,
  parsed_full_pallet_per_lb     NUMERIC,
  parsed_under_pallet_per_lb    NUMERIC,
  parsed_stump_per_spool        NUMERIC,
  parsed_box_per_100lb          NUMERIC,
  parsed_sku_overrides          JSONB NOT NULL DEFAULT '{}'::jsonb,
  validation_flags              JSONB NOT NULL DEFAULT '[]'::jsonb,
  status                        TEXT NOT NULL DEFAULT 'pending_approval'
                                  CHECK (status IN ('pending_approval', 'approved', 'scheduled', 'published', 'rejected')),
  reviewed_by                   TEXT,
  reviewed_at                   TIMESTAMPTZ,
  notes                         TEXT,
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_price_submissions_status
  ON vendor_price_submissions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vendor_price_submissions_vendor
  ON vendor_price_submissions (vendor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vendor_price_submissions_effective
  ON vendor_price_submissions (effective_date);

CREATE TABLE IF NOT EXISTS published_retail_pricing (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  effective_date              DATE NOT NULL,
  default_margin              NUMERIC NOT NULL DEFAULT 0.25,
  full_pallet_retail_per_lb   NUMERIC NOT NULL,
  under_pallet_retail_per_lb  NUMERIC NOT NULL,
  stump_retail_per_spool      NUMERIC,
  box_retail_per_100lb        NUMERIC,
  sku_retail_overrides        JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_submission_id        UUID REFERENCES vendor_price_submissions(id) ON DELETE SET NULL,
  published_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_published_retail_pricing_effective
  ON published_retail_pricing (effective_date DESC, published_at DESC);

-- Lock every table. Enable RLS and add no anon/authenticated policies.
-- The Next.js server uses SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS.
ALTER TABLE vendor_pricing_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_price_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE published_retail_pricing ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE vendor_pricing_profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE vendor_price_submissions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE published_retail_pricing FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE vendor_pricing_profiles TO service_role;
GRANT ALL ON TABLE vendor_price_submissions TO service_role;
GRANT ALL ON TABLE published_retail_pricing TO service_role;

COMMENT ON TABLE vendor_pricing_profiles IS
  'Private vendor contacts for pricing updates. Service-role only.';
COMMENT ON TABLE vendor_price_submissions IS
  'Private vendor cost submissions awaiting Jason approval. Service-role only.';
COMMENT ON TABLE published_retail_pricing IS
  'Published customer retail rates. Read server-side only; never expose margin or vendor cost.';
