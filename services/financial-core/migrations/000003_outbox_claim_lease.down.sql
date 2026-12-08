DROP INDEX IF EXISTS idx_outbox_events_claimed_lease;

UPDATE outbox_events
SET status = 'FAILED'
WHERE status IN ('CLAIMED', 'DEAD_LETTER');

ALTER TABLE outbox_events
    DROP CONSTRAINT IF EXISTS outbox_events_status_check;

ALTER TABLE outbox_events
    DROP COLUMN IF EXISTS lease_expires_at,
    DROP COLUMN IF EXISTS claimed_at,
    DROP COLUMN IF EXISTS claim_id,
    ADD CONSTRAINT outbox_events_status_check CHECK (status IN ('PENDING', 'PUBLISHED', 'FAILED'));
