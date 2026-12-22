-- Tokenized vendor freight quote links for Order-to-Cash RFQs.
-- Additive and safe to re-run. Service-role only; no anon/authenticated access.

ALTER TABLE public.wire_order_vendor_rfqs
  ADD COLUMN IF NOT EXISTS response_token TEXT,
  ADD COLUMN IF NOT EXISTS response_token_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS origin_warehouse TEXT;

UPDATE public.wire_order_vendor_rfqs
SET response_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
WHERE response_token IS NULL OR btrim(response_token) = '';

ALTER TABLE public.wire_order_vendor_rfqs
  ALTER COLUMN response_token SET DEFAULT (
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'wire_order_vendor_rfqs_response_token_key'
      AND conrelid = 'public.wire_order_vendor_rfqs'::regclass
  ) THEN
    ALTER TABLE public.wire_order_vendor_rfqs
      ADD CONSTRAINT wire_order_vendor_rfqs_response_token_key UNIQUE (response_token);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wire_order_vendor_rfqs_response_token
  ON public.wire_order_vendor_rfqs (response_token);

COMMENT ON COLUMN public.wire_order_vendor_rfqs.response_token IS
  'Unguessable public token for /vendor-rfq/<token> freight quote links.';
COMMENT ON COLUMN public.wire_order_vendor_rfqs.response_token_expires_at IS
  'Optional expiry for the vendor quote link. Null means the token stays valid until the quote window closes.';
COMMENT ON COLUMN public.wire_order_vendor_rfqs.origin_warehouse IS
  'Optional vendor origin warehouse submitted with a freight quote.';
