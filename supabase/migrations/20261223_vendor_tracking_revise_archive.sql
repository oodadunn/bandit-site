-- ============================================================
-- Pre-test Order-to-Cash additions:
-- vendor tracking tokens, tracking URL, archive flag, activity log.
-- 100% additive / idempotent.
-- ============================================================

ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS tracking_url TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_tracking_token TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS vendor_tracking_token_expires_at TIMESTAMPTZ;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wire_orders_vendor_tracking_token
  ON wire_orders (vendor_tracking_token)
  WHERE vendor_tracking_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_wire_orders_archived_at
  ON wire_orders (archived_at)
  WHERE archived_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS wire_order_activity (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    UUID NOT NULL REFERENCES wire_orders(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor       TEXT NOT NULL DEFAULT 'system',
  action      TEXT NOT NULL,
  detail      TEXT,
  metadata    JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_wire_order_activity_order
  ON wire_order_activity (order_id, created_at DESC);

ALTER TABLE wire_order_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE wire_order_activity FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE wire_order_activity TO service_role;

COMMENT ON COLUMN wire_orders.vendor_tracking_token IS
  'Unguessable token for /vendor-tracking/[token]. Service-role lookup only.';
COMMENT ON COLUMN wire_orders.archived_at IS
  'When set, the order is hidden from the default admin list and KPI totals.';
COMMENT ON TABLE wire_order_activity IS
  'Order-to-Cash audit trail. Service-role only.';
