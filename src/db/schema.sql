-- CORE_ZERO Schema ACID (Missões 01–04)
-- Uso exclusivo de simulação com créditos fictícios (FCT).

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('player', 'analyst', 'admin')) DEFAULT 'player',
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'LOCKED')) DEFAULT 'ACTIVE',
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  ip TEXT NOT NULL,
  user_agent TEXT NOT NULL,
  device_fingerprint TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0, 1)),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details_json TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only');
END;

-- Missão 02: Double-Entry Ledger (append-only)
CREATE TABLE IF NOT EXISTS ledger_accounts (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  owner_user_id TEXT REFERENCES users(id),
  account_type TEXT NOT NULL CHECK (
    account_type IN (
      'SYSTEM_TREASURY',
      'SYSTEM_HOUSE_POOL',
      'USER_AVAILABLE',
      'USER_RESERVED'
    )
  ),
  currency TEXT NOT NULL DEFAULT 'FCT' CHECK (currency = 'FCT'),
  balance_minor INTEGER NOT NULL DEFAULT 0 CHECK (
    account_type LIKE 'SYSTEM_%' OR balance_minor >= 0
  ),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ledger_accounts_owner ON ledger_accounts(owner_user_id);

CREATE TABLE IF NOT EXISTS ledger_transactions (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  tx_type TEXT NOT NULL CHECK (
    tx_type IN (
      'CREDIT_GRANT',
      'CREDIT_REVERSAL',
      'ROUND_RESERVE',
      'ROUND_SETTLE',
      'ROUND_RELEASE'
    )
  ),
  reference_id TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS trg_ledger_tx_no_update
BEFORE UPDATE ON ledger_transactions
BEGIN
  SELECT RAISE(ABORT, 'ledger is append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_ledger_tx_no_delete
BEFORE DELETE ON ledger_transactions
BEGIN
  SELECT RAISE(ABORT, 'ledger is append-only');
END;

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  tx_id TEXT NOT NULL REFERENCES ledger_transactions(id),
  account_id TEXT NOT NULL REFERENCES ledger_accounts(id),
  signed_delta_minor INTEGER NOT NULL CHECK (signed_delta_minor != 0),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ledger_entries_tx_id ON ledger_entries(tx_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_account_id ON ledger_entries(account_id);

CREATE TRIGGER IF NOT EXISTS trg_ledger_entries_no_update
BEFORE UPDATE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'ledger is append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_ledger_entries_no_delete
BEFORE DELETE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'ledger is append-only');
END;

-- Missão 03: Rodadas Experimentais (isoladas do Risk Engine)
CREATE TABLE IF NOT EXISTS game_rounds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  stake_minor INTEGER NOT NULL CHECK (stake_minor > 0),
  payout_minor INTEGER NOT NULL DEFAULT 0 CHECK (payout_minor >= 0),
  client_seed TEXT NOT NULL,
  server_seed TEXT NOT NULL,
  server_seed_hash TEXT NOT NULL,
  nonce INTEGER NOT NULL,
  outcome TEXT CHECK (outcome IN ('WIN', 'LOSS')),
  status TEXT NOT NULL CHECK (status IN ('RESERVED', 'EXECUTED', 'SETTLED', 'CANCELLED')),
  reserve_tx_id TEXT NOT NULL REFERENCES ledger_transactions(id),
  settle_tx_id TEXT REFERENCES ledger_transactions(id),
  created_at TEXT NOT NULL,
  settled_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_game_rounds_user_id ON game_rounds(user_id);

-- Missão 04 & 06D: Payment Operations & State Machine
CREATE TABLE IF NOT EXISTS payment_operations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  provider TEXT NOT NULL CHECK (provider IN ('mock', 'synthetic_bank', 'webhook_test')),
  provider_tx_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  payload_sha256 TEXT,
  expected_amount_minor INTEGER NOT NULL CHECK (expected_amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'FCT' CHECK (currency = 'FCT'),
  ledger_mode TEXT NOT NULL DEFAULT 'local_unit_only' CHECK (
    ledger_mode IN ('financial_core', 'local_unit_only')
  ),
  financial_core_wallet_id TEXT,
  financial_core_tx_id TEXT,
  financial_core_reversal_tx_id TEXT,
  state TEXT NOT NULL CHECK (
    state IN (
      'CREATED',
      'PENDING',
      'PROCESSING',
      'CONFIRMED',
      'FAILED',
      'CANCELLED',
      'REVERSED',
      'RECONCILIATION_REQUIRED'
    )
  ),
  failure_reason TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_ops_user_id ON payment_operations(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_ops_provider_tx ON payment_operations(provider, provider_tx_id);
CREATE INDEX IF NOT EXISTS idx_payment_ops_fc_tx ON payment_operations(financial_core_tx_id);

CREATE TABLE IF NOT EXISTS payment_state_history (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL REFERENCES payment_operations(id),
  from_state TEXT,
  to_state TEXT NOT NULL,
  reason TEXT NOT NULL,
  actor TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_history_op ON payment_state_history(operation_id);

CREATE TRIGGER IF NOT EXISTS trg_payment_history_no_update
BEFORE UPDATE ON payment_state_history
BEGIN
  SELECT RAISE(ABORT, 'payment_state_history is append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_payment_history_no_delete
BEFORE DELETE ON payment_state_history
BEGIN
  SELECT RAISE(ABORT, 'payment_state_history is append-only');
END;

-- Webhooks, Fila Assíncrona e Dead-Letter Queue
CREATE TABLE IF NOT EXISTS webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('mock', 'synthetic_bank', 'webhook_test')),
  event_type TEXT NOT NULL,
  operation_id TEXT NOT NULL,
  provider_tx_id TEXT NOT NULL,
  signature_kid TEXT NOT NULL,
  signature_timestamp INTEGER NOT NULL,
  payload_sha256 TEXT NOT NULL,
  raw_payload TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('RECEIVED', 'PROCESSED', 'IGNORED_STALE', 'FAILED', 'DEAD_LETTERED')
  ),
  error_code TEXT,
  received_at TEXT NOT NULL,
  processed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_op ON webhook_events(operation_id);

CREATE TABLE IF NOT EXISTS webhook_jobs (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE REFERENCES webhook_events(event_id),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'PROCESSING', 'RETRYING', 'DONE', 'DEAD_LETTERED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  next_run_at INTEGER NOT NULL,
  lease_owner TEXT,
  lease_expires_at INTEGER,
  processing_started_at TEXT,
  reclaimed_count INTEGER NOT NULL DEFAULT 0,
  fencing_token INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_webhook_jobs_due ON webhook_jobs(status, next_run_at);
CREATE INDEX IF NOT EXISTS idx_webhook_jobs_lease ON webhook_jobs(status, lease_expires_at);

CREATE TABLE IF NOT EXISTS webhook_dlq (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES webhook_events(event_id),
  job_id TEXT NOT NULL REFERENCES webhook_jobs(id),
  provider TEXT NOT NULL,
  reason TEXT NOT NULL,
  error_code TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  raw_payload TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'REPLAYED', 'DISCARDED')) DEFAULT 'OPEN',
  moved_at TEXT NOT NULL,
  replayed_at TEXT,
  replayed_by TEXT
);

CREATE TABLE IF NOT EXISTS circuit_breakers (
  provider TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('CLOSED', 'OPEN', 'HALF_OPEN')) DEFAULT 'CLOSED',
  failure_count INTEGER NOT NULL DEFAULT 0,
  half_open_successes INTEGER NOT NULL DEFAULT 0,
  opened_at INTEGER,
  updated_at INTEGER NOT NULL
);

-- Reconciliação Three-Way & Cruzada Financial Core
CREATE TABLE IF NOT EXISTS reconciliation_runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  total_checked INTEGER NOT NULL,
  auto_reconciled INTEGER NOT NULL,
  findings_count INTEGER NOT NULL,
  unexplained_divergences INTEGER NOT NULL,
  ledger_invariants_ok INTEGER NOT NULL CHECK (ledger_invariants_ok IN (0, 1)),
  ledger_mode TEXT NOT NULL DEFAULT 'local_unit_only',
  financial_core_checked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reconciliation_findings (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES reconciliation_runs(id),
  operation_id TEXT,
  provider TEXT,
  finding_type TEXT NOT NULL CHECK (
    finding_type IN (
      'MISSED_WEBHOOK_AUTO_RECONCILED',
      'AMOUNT_MISMATCH',
      'STATE_DIVERGENCE',
      'MISSING_LEDGER_ENTRY',
      'ORPHAN_PROVIDER_OPERATION',
      'LEDGER_INVARIANT_VIOLATION',
      'FINANCIAL_CORE_TX_MISSING',
      'FINANCIAL_CORE_REVERSAL_MISSING',
      'FINANCIAL_CORE_OWNER_MISMATCH',
      'FINANCIAL_CORE_AMOUNT_MISMATCH',
      'FINANCIAL_CORE_UNAVAILABLE',
      'FINANCIAL_CORE_INVALID_RESPONSE',
      'PENDING_WEBHOOK_STALE',
      'DUPLICATE_REVERSAL_DETECTED'
    )
  ),
  severity TEXT NOT NULL CHECK (severity IN ('INFO', 'MEDIUM', 'HIGH', 'CRITICAL')),
  resolved INTEGER NOT NULL DEFAULT 0 CHECK (resolved IN (0, 1)),
  details_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recon_findings_run ON reconciliation_findings(run_id);

-- Risk Engine Explicável
CREATE TABLE IF NOT EXISTS risk_events (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  session_id TEXT,
  ip TEXT,
  rule_code TEXT NOT NULL,
  weight INTEGER NOT NULL,
  explanation TEXT NOT NULL,
  evidence_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_risk_events_user ON risk_events(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_risk_events_rule ON risk_events(rule_code, created_at);

CREATE TABLE IF NOT EXISTS risk_assessments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
  band TEXT NOT NULL CHECK (band IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  factors_json TEXT NOT NULL,
  explanation_summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_risk_assessments_user ON risk_assessments(user_id, created_at);

CREATE TABLE IF NOT EXISTS risk_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  assessment_id TEXT REFERENCES risk_assessments(id),
  rule_code TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('MEDIUM', 'HIGH', 'CRITICAL')),
  score INTEGER NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'CLOSED')) DEFAULT 'OPEN',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS risk_review_queue (
  id TEXT PRIMARY KEY,
  alert_id TEXT NOT NULL REFERENCES risk_alerts(id),
  user_id TEXT,
  priority TEXT NOT NULL CHECK (priority IN ('MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'IN_REVIEW', 'RESOLVED')) DEFAULT 'PENDING',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS risk_decisions (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES risk_review_queue(id),
  decided_by TEXT NOT NULL REFERENCES users(id),
  decision TEXT NOT NULL CHECK (decision IN ('APPROVE_LEGITIMATE', 'FALSE_POSITIVE', 'ESCALATE', 'MONITOR')),
  justification TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS trg_risk_decisions_no_update
BEFORE UPDATE ON risk_decisions
BEGIN
  SELECT RAISE(ABORT, 'risk_decisions is append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_risk_decisions_no_delete
BEFORE DELETE ON risk_decisions
BEGIN
  SELECT RAISE(ABORT, 'risk_decisions is append-only');
END;

CREATE TABLE IF NOT EXISTS risk_disputes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  alert_id TEXT REFERENCES risk_alerts(id),
  reason TEXT NOT NULL,
  evidence_text TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'UPHELD', 'REJECTED')) DEFAULT 'OPEN',
  resolution_notes TEXT,
  resolved_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS risk_false_positives (
  id TEXT PRIMARY KEY,
  alert_id TEXT NOT NULL REFERENCES risk_alerts(id),
  rule_code TEXT NOT NULL,
  reported_by TEXT NOT NULL REFERENCES users(id),
  notes TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Metadata de Chaves e Rotação de Segredos (nunca armazena segredo em claro)
CREATE TABLE IF NOT EXISTS secret_keys (
  scope TEXT NOT NULL,
  kid TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'GRACE', 'REVOKED')),
  fingerprint_sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  PRIMARY KEY (scope, kid)
);
