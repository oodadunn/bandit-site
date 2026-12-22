-- Multi-vendor freight RFQs for Order-to-Cash.
-- Idempotent and safe to re-run. Service-role only; no anon/authenticated access.

CREATE TABLE IF NOT EXISTS public.wire_order_vendor_rfqs (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id             UUID NOT NULL REFERENCES public.wire_orders(id) ON DELETE CASCADE,
  vendor_id            UUID NOT NULL REFERENCES public.vendors(id),
  status               TEXT NOT NULL DEFAULT 'draft',
  email_subject        TEXT,
  email_body           TEXT,
  requested_at         TIMESTAMPTZ,
  wire_cost_cents      INTEGER,
  freight_cost_cents   INTEGER,
  delivered_cost_cents INTEGER,
  lead_time            TEXT,
  notes                TEXT,
  quoted_at            TIMESTAMPTZ,
  selected_at          TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT wire_order_vendor_rfqs_status_check
    CHECK (status IN ('draft', 'requested', 'quoted', 'selected', 'declined')),
  CONSTRAINT wire_order_vendor_rfqs_order_vendor_key
    UNIQUE (order_id, vendor_id)
);

CREATE INDEX IF NOT EXISTS idx_wire_order_vendor_rfqs_order_id
  ON public.wire_order_vendor_rfqs (order_id);

ALTER TABLE public.wire_order_vendor_rfqs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.wire_order_vendor_rfqs FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.wire_order_vendor_rfqs TO service_role;

COMMENT ON TABLE public.wire_order_vendor_rfqs IS
  'Per-vendor freight RFQ and quote comparison rows for Order-to-Cash. Service-role only.';
