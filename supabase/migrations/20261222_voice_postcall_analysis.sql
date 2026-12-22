-- Persist ElevenLabs post-call data collection and evaluation results.
-- Existing inserts keep working if this has not been applied yet: the
-- post-call webhook retries the upsert without these columns on failure.

ALTER TABLE calls ADD COLUMN IF NOT EXISTS data_collection JSONB;
ALTER TABLE calls ADD COLUMN IF NOT EXISTS evaluation_results JSONB;
