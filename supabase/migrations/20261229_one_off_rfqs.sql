-- ============================================================
-- One-off RFQ magic links: buyer request + blinded vendor quotes
-- Additive and safe to re-run. Service-role only.
-- Follows the vendor_pricing_magic_links security pattern.
-- ============================================================

CREATE TABLE IF NOT EXISTS rfq_requests (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_number      TEXT UNIQUE NOT NULL,
  brand           TEXT NOT NULL DEFAULT 'fvwire' CHECK (brand IN ('fvwire', 'bandit')),
  buyer_token     TEXT UNIQUE NOT NULL,
  buyer_name      TEXT,
  buyer_company   TEXT,
  buyer_email     TEXT,
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'buyer_submitted', 'vendors_invited', 'quoted', 'closed')),
  valid_days      INTEGER NOT NULL DEFAULT 10,
  notes           TEXT,
  expires_at      TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
  submitted_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rfq_line_items (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_id            UUID NOT NULL REFERENCES rfq_requests(id) ON DELETE CASCADE,
  line_order        INTEGER NOT NULL DEFAULT 1,
  wire_type         TEXT NOT NULL,
  gauge             TEXT NOT NULL,
  finish            TEXT NOT NULL,
  size_spec         TEXT NOT NULL,
  unit              TEXT NOT NULL,
  qty               NUMERIC NOT NULL,
  est_weight_lb     NUMERIC,
  full_pallet_qty   INTEGER,
  dest_zip          TEXT NOT NULL,
  dest_city         TEXT,
  cadence           TEXT NOT NULL DEFAULT 'One-Time',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rfq_vendor_invites (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_id          UUID NOT NULL REFERENCES rfq_requests(id) ON DELETE CASCADE,
  vendor_id       UUID REFERENCES vendors(id) ON DELETE SET NULL,
  vendor_name     TEXT NOT NULL,
  vendor_email    TEXT,
  vendor_token    TEXT UNIQUE NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'submitted')),
  submitted_at    TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rfq_vendor_line_quotes (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_id       UUID NOT NULL REFERENCES rfq_vendor_invites(id) ON DELETE CASCADE,
  line_item_id    UUID NOT NULL REFERENCES rfq_line_items(id) ON DELETE CASCADE,
  unit_price      NUMERIC,
  price_basis     TEXT,
  ship_from_zip   TEXT,
  freight_usd     NUMERIC,
  lead_time       TEXT,
  notes           TEXT,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (invite_id, line_item_id)
);

CREATE INDEX IF NOT EXISTS idx_rfq_requests_buyer_token
  ON rfq_requests (buyer_token);

CREATE INDEX IF NOT EXISTS idx_rfq_requests_status_created
  ON rfq_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rfq_line_items_rfq
  ON rfq_line_items (rfq_id, line_order);

CREATE INDEX IF NOT EXISTS idx_rfq_vendor_invites_rfq
  ON rfq_vendor_invites (rfq_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rfq_vendor_invites_token
  ON rfq_vendor_invites (vendor_token);

CREATE INDEX IF NOT EXISTS idx_rfq_vendor_line_quotes_invite
  ON rfq_vendor_line_quotes (invite_id);

ALTER TABLE rfq_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfq_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfq_vendor_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfq_vendor_line_quotes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE rfq_requests FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE rfq_line_items FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE rfq_vendor_invites FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE rfq_vendor_line_quotes FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE rfq_requests TO service_role;
GRANT ALL ON TABLE rfq_line_items TO service_role;
GRANT ALL ON TABLE rfq_vendor_invites TO service_role;
GRANT ALL ON TABLE rfq_vendor_line_quotes TO service_role;

COMMENT ON TABLE rfq_requests IS
  'One-off RFQ headers. Buyer magic-link token. Service-role only. Never expose buyer identity to vendors.';
COMMENT ON COLUMN rfq_requests.buyer_token IS
  '48-char hex magic-link token for /rfq/<token>. Unique and unguessable.';
COMMENT ON COLUMN rfq_requests.brand IS
  'White-label brand for the public RFQ pages: fvwire or bandit.';
COMMENT ON TABLE rfq_line_items IS
  'Generic wire line items for a one-off RFQ. Destination is ZIP + city/state only.';
COMMENT ON TABLE rfq_vendor_invites IS
  'Blinded vendor quote invites. vendor_token is the public /vendors/rfq/<token> magic link.';
COMMENT ON COLUMN rfq_vendor_invites.vendor_token IS
  '48-char hex magic-link token for /vendors/rfq/<token>. Unique and unguessable.';
COMMENT ON TABLE rfq_vendor_line_quotes IS
  'Per-line vendor prices for a one-off RFQ invite. Service-role only.';
