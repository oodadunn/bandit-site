-- ============================================================
-- Order-to-Cash operations for Bandit Wire LLC
-- Extends wire_orders with the full quote → vendor freight →
-- customer Sales Order → payment → PO → logistics lifecycle.
-- Private / service-role only. Vendor costs and margins never
-- leave authenticated admin routes.
-- ============================================================

-- Quote intake already writes these tables from the Next.js server.
-- Create them if a fresh environment is missing the original DDL.
CREATE TABLE IF NOT EXISTS wire_orders (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  status             TEXT,
  customer_id        UUID,
  customer_name      TEXT,
  company            TEXT,
  email              TEXT,
  phone              TEXT,
  delivery_address   TEXT,
  delivery_city      TEXT,
  delivery_state     TEXT,
  delivery_zip       TEXT,
  equipment_make     TEXT,
  equipment_model    TEXT,
  customer_notes     TEXT,
  product_subtotal   NUMERIC,
  freight_status     TEXT
);

CREATE TABLE IF NOT EXISTS wire_order_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id       UUID REFERENCES wire_orders(id) ON DELETE CASCADE,
  product_id     TEXT,
  product_name   TEXT,
  gauge          TEXT,
  length_ft      NUMERIC,
  package_label  TEXT,
  unit_price     NUMERIC,
  quantity       INTEGER,
  line_total     NUMERIC
);

CREATE INDEX IF NOT EXISTS idx_wire_order_items_order
  ON wire_order_items (order_id);

-- Keep this migration applicable even if the earlier vendor PO migration
-- has not been applied yet. Production already has these tables.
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

INSERT INTO vendors (name, email, contact_name, payment_terms, active, notes)
SELECT
  'American Baling Products',
  'Amanda@americanbaling.com',
  'Amanda',
  'Net 15',
  true,
  'Default active wire vendor for automated purchase orders.'
WHERE NOT EXISTS (
  SELECT 1 FROM vendors WHERE lower(name) = lower('American Baling Products')
);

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
  status                TEXT NOT NULL DEFAULT 'draft',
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

-- Populate Amanda's inbox on the default wire vendor when blank.
UPDATE vendors
SET
  email = 'Amanda@americanbaling.com',
  contact_name = COALESCE(NULLIF(contact_name, ''), 'Amanda'),
  updated_at = now()
WHERE lower(name) = lower('American Baling Products')
  AND (email IS NULL OR email = '');

-- Sequential Sales Order numbers: SO-YYYY-NNNN
CREATE TABLE IF NOT EXISTS wire_sales_order_sequences (
  year        INTEGER PRIMARY KEY,
  last_value  INTEGER NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION public.next_bandit_sales_order_number(
  p_year INTEGER DEFAULT EXTRACT(YEAR FROM now())::INTEGER
)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  next_val INTEGER;
BEGIN
  INSERT INTO wire_sales_order_sequences (year, last_value)
  VALUES (p_year, 1)
  ON CONFLICT (year) DO UPDATE
    SET last_value = wire_sales_order_sequences.last_value + 1
  RETURNING last_value INTO next_val;

  RETURN 'SO-' || p_year::TEXT || '-' || lpad(next_val::TEXT, 4, '0');
END;
$$;

-- Lifecycle + vendor freight
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS ops_status TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS receiving_access TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_freight_requested_at TIMESTAMPTZ;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_wire_cost_cents INTEGER;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_freight_cost_cents INTEGER;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_delivered_cost_cents INTEGER;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_quote_notes TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_quoted_at TIMESTAMPTZ;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_freight_email_subject TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_freight_email_body TEXT;

-- Customer quote + 25% markup
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS target_margin_pct NUMERIC NOT NULL DEFAULT 25;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS customer_delivered_total_cents INTEGER;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS customer_quote_sent_at TIMESTAMPTZ;

-- Sales Order + e-sign
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS sales_order_number TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS sales_order_token TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS sales_order_signed_by_name TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS sales_order_signed_by_title TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS sales_order_signed_at TIMESTAMPTZ;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS sales_order_signature_ip TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS payment_terms TEXT DEFAULT 'Due Upon Acceptance (Card / ACH)';

-- Stripe invoice / payment
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS stripe_invoice_id TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS stripe_invoice_url TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS stripe_payment_status TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

-- Vendor PO link
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_purchase_order_id UUID REFERENCES vendor_purchase_orders(id) ON DELETE SET NULL;

-- Shipment / logistics
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS carrier_name TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS pro_bol_number TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS pickup_date DATE;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS estimated_delivery_date DATE;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS shipped_notified_at TIMESTAMPTZ;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS delivered_notified_at TIMESTAMPTZ;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS logistics_notes TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE wire_orders
SET ops_status = 'quote_requested'
WHERE ops_status IS NULL;

ALTER TABLE wire_orders
  ALTER COLUMN ops_status SET DEFAULT 'quote_requested';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'wire_orders_ops_status_check'
  ) THEN
    ALTER TABLE wire_orders
      ADD CONSTRAINT wire_orders_ops_status_check
      CHECK (
        ops_status IS NULL OR ops_status IN (
          'quote_requested',
          'vendor_freight_requested',
          'vendor_quoted',
          'customer_quoted',
          'sales_order_signed',
          'po_issued',
          'paid',
          'in_transit',
          'delivered',
          'vendor_paid'
        )
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wire_orders_sales_order_number
  ON wire_orders (sales_order_number)
  WHERE sales_order_number IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wire_orders_sales_order_token
  ON wire_orders (sales_order_token)
  WHERE sales_order_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_wire_orders_ops_status
  ON wire_orders (ops_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wire_orders_vendor_po
  ON wire_orders (vendor_purchase_order_id)
  WHERE vendor_purchase_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wire_orders_stripe_invoice
  ON wire_orders (stripe_invoice_id)
  WHERE stripe_invoice_id IS NOT NULL;

-- Lock quote + ops tables. Enable RLS and add no anon/authenticated policies.
-- The Next.js server uses SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS.
ALTER TABLE wire_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE wire_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE wire_sales_order_sequences ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE wire_orders FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE wire_order_items FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE wire_sales_order_sequences FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.next_bandit_sales_order_number(INTEGER) FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE wire_orders TO service_role;
GRANT ALL ON TABLE wire_order_items TO service_role;
GRANT ALL ON TABLE wire_sales_order_sequences TO service_role;
GRANT EXECUTE ON FUNCTION public.next_bandit_sales_order_number(INTEGER) TO service_role;

COMMENT ON TABLE wire_orders IS
  'Wire quote and Order-to-Cash records. Service-role only. Vendor cost, vendor identity, and margin stay off customer surfaces.';
COMMENT ON COLUMN wire_orders.ops_status IS
  'Order-to-Cash lifecycle status. Service-role only.';
COMMENT ON COLUMN wire_orders.customer_delivered_total_cents IS
  'Customer delivered total in cents. Default is vendor_delivered_cost_cents / 0.75 (25% gross margin) with manual override.';
COMMENT ON COLUMN wire_orders.sales_order_token IS
  'Unguessable token for /orders/so/[token]. Service-role lookup only.';
COMMENT ON TABLE wire_sales_order_sequences IS
  'Sequential Sales Order numbering by calendar year (SO-YYYY-NNNN). Service-role only.';
