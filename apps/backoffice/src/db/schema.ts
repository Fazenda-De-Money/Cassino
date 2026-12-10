export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  synthetic_handle TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('PLAYER','SUPPORT','FINANCIAL_ANALYST','SECURITY_ANALYST','COMPLIANCE','ADMIN','SUPER_ADMIN')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','VOLUNTARY_SUSPENDED','SELF_EXCLUDED','SUSPENDED_ADMIN','CLOSED')),
  declared_birth_year INTEGER NOT NULL DEFAULT 0,
  region_code TEXT NOT NULL DEFAULT 'BR-LAB',
  locale TEXT NOT NULL DEFAULT 'pt-BR',
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  mfa_secret_enc TEXT,
  mfa_last_step INTEGER,
  suspended_until TEXT,
  self_excluded_until TEXT,
  closed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role TEXT NOT NULL CHECK (role IN ('PLAYER','SUPPORT','FINANCIAL_ANALYST','SECURITY_ANALYST','COMPLIANCE','ADMIN','SUPER_ADMIN')),
  permission TEXT NOT NULL,
  granted_by TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (role, permission)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  family_id TEXT NOT NULL,
  generation INTEGER NOT NULL DEFAULT 1,
  session_scope TEXT NOT NULL DEFAULT 'ADMIN' CHECK (session_scope IN ('ADMIN','PLAYER')),
  access_jti TEXT NOT NULL UNIQUE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  mfa_verified INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL,
  user_agent_hash TEXT NOT NULL,
  user_agent_label TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_active_at TEXT NOT NULL,
  idle_expires_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  revoked_reason TEXT,
  revoked_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_family ON sessions(family_id);

CREATE TABLE IF NOT EXISTS refresh_token_history (
  token_hash TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  family_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  generation INTEGER NOT NULL,
  consumed_at TEXT,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_rth_family ON refresh_token_history(family_id);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  requested_ip_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS simulated_email_outbox (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  recipient_email TEXT NOT NULL,
  purpose TEXT NOT NULL,
  token_preview_ref TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_privacy_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  marketing_opt_in INTEGER NOT NULL DEFAULT 0,
  analytics_opt_in INTEGER NOT NULL DEFAULT 0,
  personalized_offers_opt_in INTEGER NOT NULL DEFAULT 0,
  session_anomaly_alerts INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_limits (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  daily_credit_limit INTEGER NOT NULL DEFAULT 1000,
  weekly_credit_limit INTEGER NOT NULL DEFAULT 5000,
  monthly_credit_limit INTEGER NOT NULL DEFAULT 15000,
  session_minutes_limit INTEGER NOT NULL DEFAULT 120,
  reality_check_minutes INTEGER NOT NULL DEFAULT 30,
  pending_daily_limit INTEGER,
  pending_weekly_limit INTEGER,
  pending_monthly_limit INTEGER,
  pending_effective_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_verifications (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  kyc_status TEXT NOT NULL DEFAULT 'PENDING_SIMULATED' CHECK (kyc_status IN ('PENDING_SIMULATED','VERIFIED_SIMULATED','MANUAL_REVIEW','REJECTED_SIMULATED')),
  kyc_synthetic_ref TEXT NOT NULL,
  age_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (age_status IN ('PENDING','VERIFIED_18_PLUS','UNDERAGE_BLOCKED')),
  eligibility_status TEXT NOT NULL DEFAULT 'ELIGIBLE' CHECK (eligibility_status IN ('ELIGIBLE','RESTRICTED_REGION','SELF_EXCLUDED','SUSPENDED')),
  risk_score INTEGER NOT NULL DEFAULT 12 CHECK (risk_score >= 0 AND risk_score <= 100),
  risk_tier TEXT NOT NULL DEFAULT 'LOW' CHECK (risk_tier IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  risk_factors_json TEXT NOT NULL DEFAULT '[]',
  reviewed_by TEXT,
  reviewed_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS virtual_wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  currency TEXT NOT NULL DEFAULT 'VCR',
  available_credits INTEGER NOT NULL DEFAULT 0 CHECK (available_credits >= 0),
  locked_credits INTEGER NOT NULL DEFAULT 0 CHECK (locked_credits >= 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  wallet_id TEXT NOT NULL REFERENCES virtual_wallets(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('CREDIT_GRANT_LAB','WAGER_DEBIT','PAYOUT_CREDIT','RESERVATION_RELEASE')),
  amount_credits INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED','PENDING')),
  reference_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger_entries(user_id, created_at);

CREATE TRIGGER IF NOT EXISTS trg_ledger_entries_no_update_confirmed
BEFORE UPDATE ON ledger_entries
WHEN OLD.status = 'CONFIRMED'
BEGIN
  SELECT RAISE(ABORT, 'IMMUTABLE_LEDGER_ENTRY');
END;

CREATE TRIGGER IF NOT EXISTS trg_ledger_entries_no_delete
BEFORE DELETE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'IMMUTABLE_LEDGER_ENTRY');
END;

CREATE TABLE IF NOT EXISTS game_rounds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  game_code TEXT NOT NULL,
  game_name TEXT NOT NULL,
  wager_credits INTEGER NOT NULL CHECK (wager_credits >= 0),
  payout_credits INTEGER NOT NULL CHECK (payout_credits >= 0),
  outcome TEXT NOT NULL CHECK (outcome IN ('WIN','LOSS','DRAW')),
  provably_fair_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SETTLED',
  settled_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rounds_user ON game_rounds(user_id, settled_at);

CREATE TRIGGER IF NOT EXISTS trg_game_rounds_no_update
BEFORE UPDATE ON game_rounds
BEGIN
  SELECT RAISE(ABORT, 'IMMUTABLE_GAME_ROUND');
END;

CREATE TRIGGER IF NOT EXISTS trg_game_rounds_no_delete
BEFORE DELETE ON game_rounds
BEGIN
  SELECT RAISE(ABORT, 'IMMUTABLE_GAME_ROUND');
END;

CREATE TABLE IF NOT EXISTS reconciliation_reports (
  id TEXT PRIMARY KEY,
  report_date TEXT NOT NULL,
  total_wallets INTEGER NOT NULL,
  sum_wallet_balances INTEGER NOT NULL,
  sum_ledger_net INTEGER NOT NULL,
  total_rounds_wager INTEGER NOT NULL,
  total_rounds_payout INTEGER NOT NULL,
  discrepancy_credits INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('BALANCED','DISCREPANCY_FOUND')),
  generated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  actor_id TEXT,
  actor_role TEXT,
  session_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('SUCCESS','DENIED','ERROR')),
  justification TEXT,
  ip_hash TEXT,
  before_json TEXT,
  after_json TEXT,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'IMMUTABLE_AUDIT_LOG');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'IMMUTABLE_AUDIT_LOG');
END;

CREATE TABLE IF NOT EXISTS security_alerts (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  alert_type TEXT NOT NULL,
  user_id TEXT,
  actor_id TEXT,
  ip_hash TEXT,
  summary TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','INVESTIGATING','RESOLVED','FALSE_POSITIVE')),
  triaged_by TEXT,
  resolution_note TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approval_requests (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL CHECK (action_type IN ('USER_STATUS_CHANGE','USER_ROLE_CHANGE','ROLE_PERMISSION_UPDATE','ENV_SETTINGS_UPDATE','REWARD_CAMPAIGN_ACTIVATE','REWARD_GRANT','REWARD_REVOKE')),
  target_resource_type TEXT NOT NULL,
  target_resource_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  justification TEXT NOT NULL,
  maker_id TEXT NOT NULL REFERENCES users(id),
  maker_role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED','EXPIRED')),
  checker_id TEXT REFERENCES users(id),
  checker_role TEXT,
  checker_note TEXT,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  executed_at TEXT
);

CREATE TABLE IF NOT EXISTS bootstrap_state (
  key TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS env_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  description TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  locked_until TEXT
);

CREATE TABLE IF NOT EXISTS used_mfa_challenges (
  jti TEXT PRIMARY KEY,
  used_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reward_wallets (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  points_balance INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  lifetime_granted INTEGER NOT NULL DEFAULT 0,
  lifetime_revoked INTEGER NOT NULL DEFAULT 0,
  lifetime_expired INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reward_catalog (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('BADGE','COSMETIC','LAB_PERK')),
  points_cost INTEGER NOT NULL CHECK (points_cost >= 0),
  monetary_value INTEGER NOT NULL DEFAULT 0 CHECK (monetary_value = 0),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reward_rules (
  id TEXT PRIMARY KEY,
  rule_code TEXT NOT NULL,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  points_amount INTEGER NOT NULL CHECK (points_amount > 0),
  max_grants_per_user INTEGER NOT NULL DEFAULT 1 CHECK (max_grants_per_user > 0),
  max_total_grants INTEGER NOT NULL DEFAULT 100 CHECK (max_total_grants > 0),
  expiration_days INTEGER NOT NULL DEFAULT 30 CHECK (expiration_days > 0),
  eligibility_json TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (rule_code, version)
);

CREATE TABLE IF NOT EXISTS reward_campaigns (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  rule_id TEXT NOT NULL REFERENCES reward_rules(id),
  catalog_id TEXT NOT NULL REFERENCES reward_catalog(id),
  status TEXT NOT NULL DEFAULT 'INACTIVE' CHECK (status IN ('INACTIVE','PENDING_APPROVAL','ACTIVE','PAUSED','ARCHIVED')),
  created_by TEXT NOT NULL,
  activated_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reward_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  campaign_id TEXT NOT NULL REFERENCES reward_campaigns(id),
  rule_id TEXT NOT NULL REFERENCES reward_rules(id),
  rule_version INTEGER NOT NULL,
  grant_period_key TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  points_amount INTEGER NOT NULL CHECK (points_amount > 0),
  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL','GRANTED','EXPIRED','REVOKED')),
  expires_at TEXT NOT NULL,
  maker_id TEXT NOT NULL,
  checker_id TEXT,
  justification TEXT NOT NULL,
  revoked_by TEXT,
  revoked_at TEXT,
  revocation_reason TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reward_grants_unique_active_period
ON reward_grants(user_id, campaign_id, rule_version, grant_period_key)
WHERE status != 'REVOKED';

CREATE TABLE IF NOT EXISTS admin_webauthn_credentials (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  credential_id TEXT NOT NULL UNIQUE,
  public_key_jwk TEXT NOT NULL,
  algorithm INTEGER NOT NULL,
  sign_count INTEGER NOT NULL DEFAULT 0,
  transports_json TEXT NOT NULL DEFAULT '[]',
  label TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_admin_webauthn_user ON admin_webauthn_credentials(user_id);

CREATE TABLE IF NOT EXISTS webauthn_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL CHECK (purpose IN ('REGISTER','AUTHENTICATE')),
  challenge TEXT NOT NULL UNIQUE,
  expected_origin TEXT NOT NULL,
  expected_rp_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
`;
