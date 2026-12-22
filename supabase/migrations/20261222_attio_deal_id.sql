-- Persist the Attio Deal created for each Order-to-Cash quote.
-- Additive and safe to re-run. Apply before merging Deal sync.

ALTER TABLE wire_orders
  ADD COLUMN IF NOT EXISTS attio_deal_id TEXT;

CREATE INDEX IF NOT EXISTS idx_wire_orders_attio_deal_id
  ON wire_orders (attio_deal_id)
  WHERE attio_deal_id IS NOT NULL;

COMMENT ON COLUMN wire_orders.attio_deal_id IS
  'Attio Deal record_id created from the inbound quote and updated through Order-to-Cash.';
