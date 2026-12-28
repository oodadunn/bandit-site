-- ============================================================
-- Tokenized vendor pricing + LTL pallet-spec magic links
-- Additive and safe to re-run. Service-role only.
-- Does not drop or rewrite existing vendor pricing rows.
-- ============================================================

CREATE TABLE IF NOT EXISTS vendor_pricing_magic_links (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token           TEXT NOT NULL,
  vendor_id       UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  priority_note   TEXT,
  expires_at      TIMESTAMPTZ,
  revoked_at      TIMESTAMPTZ,
  last_opened_at  TIMESTAMPTZ,
  submitted_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'vendor_pricing_magic_links_token_key'
      AND conrelid = 'public.vendor_pricing_magic_links'::regclass
  ) THEN
    ALTER TABLE vendor_pricing_magic_links
      ADD CONSTRAINT vendor_pricing_magic_links_token_key UNIQUE (token);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_vendor_pricing_magic_links_token
  ON vendor_pricing_magic_links (token);

CREATE INDEX IF NOT EXISTS idx_vendor_pricing_magic_links_vendor
  ON vendor_pricing_magic_links (vendor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_vendor_pricing_magic_links_active
  ON vendor_pricing_magic_links (vendor_id, revoked_at, expires_at);

ALTER TABLE vendor_price_submissions
  ADD COLUMN IF NOT EXISTS magic_link_id UUID REFERENCES vendor_pricing_magic_links(id) ON DELETE SET NULL;

ALTER TABLE vendor_price_submissions
  ADD COLUMN IF NOT EXISTS packaging_specs JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE vendor_price_submissions
  ADD COLUMN IF NOT EXISTS warehouse_zips TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE vendor_price_submissions
  ADD COLUMN IF NOT EXISTS uploaded_file_url TEXT;

ALTER TABLE vendor_price_submissions
  ADD COLUMN IF NOT EXISTS canonical_vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL;

ALTER TABLE vendor_price_submissions
  ADD COLUMN IF NOT EXISTS lead_time_days INTEGER;

ALTER TABLE vendor_price_submissions
  ADD COLUMN IF NOT EXISTS confirm_on_file BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE vendor_price_submissions
  ADD COLUMN IF NOT EXISTS adjustment_note TEXT;

CREATE INDEX IF NOT EXISTS idx_vendor_price_submissions_magic_link
  ON vendor_price_submissions (magic_link_id);

CREATE INDEX IF NOT EXISTS idx_vendor_price_submissions_canonical_vendor
  ON vendor_price_submissions (canonical_vendor_id, created_at DESC);

ALTER TABLE vendor_pricing_magic_links ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE vendor_pricing_magic_links FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE vendor_pricing_magic_links TO service_role;

COMMENT ON TABLE vendor_pricing_magic_links IS
  'Unguessable public tokens for /vendors/pricing/<token>. Service-role only. Never expose other vendors.';
COMMENT ON COLUMN vendor_pricing_magic_links.token IS
  'Cryptographically random hex token. Unique and unguessable.';
COMMENT ON COLUMN vendor_pricing_magic_links.priority_note IS
  'Optional RFQ banner shown to the vendor, e.g. an active customer inquiry.';
COMMENT ON COLUMN vendor_price_submissions.magic_link_id IS
  'Magic link that produced this vendor pricing submission, when source is magic_link.';
COMMENT ON COLUMN vendor_price_submissions.packaging_specs IS
  'Vendor-submitted LTL pallet specs for Priority1 quoting. Unverified until admin promotion.';
COMMENT ON COLUMN vendor_price_submissions.warehouse_zips IS
  'Ship-from warehouse ZIPs submitted with this pricing update.';
COMMENT ON COLUMN vendor_price_submissions.canonical_vendor_id IS
  'Canonical vendors.id for this submission. vendor_id may still point at vendor_pricing_profiles.';
COMMENT ON COLUMN vendor_price_submissions.uploaded_file_url IS
  'Optional private storage path or filename for an uploaded PDF/XLSX/CSV price sheet.';
