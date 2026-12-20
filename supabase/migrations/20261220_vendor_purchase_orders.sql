-- ============================================================
-- Vendor Purchase Orders + AP tracker
-- Private tables. Service-role only. Zero public read policies.
-- Vendor names, vendor costs, and PO records never leave the server
-- except through authenticated admin routes.
-- ============================================================

CREATE TABLE IF NOT EXISTS vendors (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  email           TEXT,
  contact_name    TEXT,
  payment_terms   TEXT NOT NULL DEFAULT 'Net 15',
  active          BOOLEAN NOT NULL DEFAULT true,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendors_active
  ON vendors (active, name);

-- Seed the default wire vendor and copy any existing private pricing profiles.
INSERT INTO vendors (name, email, contact_name, payment_terms, active, notes)
SELECT
  'American Baling Products',
  NULL,
  NULL,
  'Net 15',
  true,
  'Default active wire vendor for automated purchase orders.'
WHERE NOT EXISTS (
  SELECT 1 FROM vendors WHERE lower(name) = lower('American Baling Products')
);

INSERT INTO vendors (name, email, contact_name, payment_terms, active, notes)
SELECT
  p.vendor_name,
  NULLIF(p.allowed_emails[1], ''),
  p.contact_name,
  'Net 15',
  p.active,
  'Imported from vendor_pricing_profiles.'
FROM vendor_pricing_profiles p
WHERE NOT EXISTS (
  SELECT 1 FROM vendors v WHERE lower(v.name) = lower(p.vendor_name)
);

CREATE TABLE IF NOT EXISTS vendor_po_sequences (
  year        INTEGER PRIMARY KEY,
  last_value  INTEGER NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION public.next_bandit_po_number(p_year INTEGER DEFAULT EXTRACT(YEAR FROM now())::INTEGER)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  next_val INTEGER;
BEGIN
  INSERT INTO vendor_po_sequences (year, last_value)
  VALUES (p_year, 1)
  ON CONFLICT (year) DO UPDATE
    SET last_value = vendor_po_sequences.last_value + 1
  RETURNING last_value INTO next_val;

  RETURN 'BW-PO-' || p_year::TEXT || '-' || lpad(next_val::TEXT, 4, '0');
END;
$$;

CREATE TABLE IF NOT EXISTS vendor_purchase_orders (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number             TEXT NOT NULL UNIQUE,
  order_id              TEXT,
  stripe_session_id     TEXT,
  stripe_invoice_id     TEXT,
  stripe_subscription_id TEXT,
  vendor_id             UUID REFERENCES vendors(id) ON DELETE SET NULL,
  vendor_name           TEXT NOT NULL,
  vendor_email          TEXT,
  status                TEXT NOT NULL DEFAULT 'draft'
                          CHECK (status IN ('draft', 'sent', 'scheduled_mercury', 'paid', 'void')),
  ship_to               JSONB NOT NULL DEFAULT '{}'::jsonb,
  line_items            JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal_cents        INTEGER NOT NULL DEFAULT 0,
  freight_cents         INTEGER NOT NULL DEFAULT 0,
  total_cents           INTEGER NOT NULL DEFAULT 0,
  payment_terms         TEXT NOT NULL DEFAULT 'Net 15',
  due_date              DATE,
  mercury_payment_ref   TEXT,
  drive_file_id         TEXT,
  drive_web_view_link   TEXT,
  resend_email_id       TEXT,
  sent_at               TIMESTAMPTZ,
  paid_at               TIMESTAMPTZ,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_vendor_purchase_orders_stripe_session
  ON vendor_purchase_orders (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_vendor_purchase_orders_stripe_invoice
  ON vendor_purchase_orders (stripe_invoice_id)
  WHERE stripe_invoice_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_vendor_purchase_orders_status
  ON vendor_purchase_orders (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_vendor_purchase_orders_vendor
  ON vendor_purchase_orders (vendor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_vendor_purchase_orders_subscription
  ON vendor_purchase_orders (stripe_subscription_id, created_at DESC)
  WHERE stripe_subscription_id IS NOT NULL;

-- Lock every table. Enable RLS and add no anon/authenticated policies.
-- The Next.js server uses SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS.
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_po_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_purchase_orders ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE vendors FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE vendor_po_sequences FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE vendor_purchase_orders FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.next_bandit_po_number(INTEGER) FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE vendors TO service_role;
GRANT ALL ON TABLE vendor_po_sequences TO service_role;
GRANT ALL ON TABLE vendor_purchase_orders TO service_role;
GRANT EXECUTE ON FUNCTION public.next_bandit_po_number(INTEGER) TO service_role;

COMMENT ON TABLE vendors IS
  'Private vendor directory for purchasing. Service-role only.';
COMMENT ON TABLE vendor_purchase_orders IS
  'Private vendor purchase orders and AP tracking. Service-role only. Never expose vendor cost.';
COMMENT ON TABLE vendor_po_sequences IS
  'Sequential PO numbering by calendar year (BW-PO-YYYY-NNNN). Service-role only.';
