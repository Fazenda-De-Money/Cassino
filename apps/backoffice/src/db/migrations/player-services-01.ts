import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { runInTransaction } from "@/db/connection";

const MIGRATION_ID = "0001_player_services_01";
const migratedConnections = new WeakSet<DatabaseSync>();

const FALLBACK_SQL = `
CREATE TABLE IF NOT EXISTS player_services_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY, protocol_code TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL CHECK (category IN ('ACCESS_ISSUE','MY_ACCOUNT','SECURITY','TECHNICAL_ERROR','PRIVACY','SUGGESTIONS','OTHER')),
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_PROGRESS','WAITING_USER','RESOLVED','CLOSED')),
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW','MEDIUM','HIGH','URGENT')),
  assigned_to TEXT REFERENCES users(id), idempotency_key TEXT, reopened_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, resolved_at TEXT, closed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_queue ON support_tickets(status, priority, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_support_tickets_idemp ON support_tickets(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE TABLE IF NOT EXISTS support_messages (
  id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id), sender_role TEXT NOT NULL, body TEXT NOT NULL,
  is_internal INTEGER NOT NULL DEFAULT 0 CHECK (is_internal IN (0,1)), created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON support_messages(ticket_id, created_at ASC);
CREATE TABLE IF NOT EXISTS support_attachments (
  id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  message_id TEXT REFERENCES support_messages(id) ON DELETE SET NULL, uploader_id TEXT NOT NULL REFERENCES users(id),
  storage_key TEXT NOT NULL UNIQUE, original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/png','image/jpeg','image/webp','application/pdf')),
  byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 5242880),
  sha256 TEXT NOT NULL, scan_status TEXT NOT NULL DEFAULT 'UNSCANNED_NO_LOCAL_AV',
  quarantine_status TEXT NOT NULL DEFAULT 'QUARANTINE_PENDING_SCAN', created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_attachments_ticket ON support_attachments(ticket_id, created_at ASC);
CREATE TABLE IF NOT EXISTS support_assignments (
  id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  assigned_to TEXT REFERENCES users(id), assigned_by TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_assignments_ticket ON support_assignments(ticket_id, created_at DESC);
CREATE TABLE IF NOT EXISTS support_status_history (
  id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  from_status TEXT NOT NULL, to_status TEXT NOT NULL, changed_by TEXT NOT NULL REFERENCES users(id),
  changed_by_role TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_status_ticket ON support_status_history(ticket_id, created_at ASC);
CREATE TABLE IF NOT EXISTS support_audit_events (
  id TEXT PRIMARY KEY, ticket_id TEXT REFERENCES support_tickets(id) ON DELETE SET NULL,
  actor_id TEXT NOT NULL, actor_role TEXT NOT NULL, action TEXT NOT NULL, details_json TEXT,
  ip_hash TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_audit_ticket ON support_audit_events(ticket_id, created_at DESC);
CREATE TRIGGER IF NOT EXISTS trg_support_audit_no_update BEFORE UPDATE ON support_audit_events BEGIN SELECT RAISE(ABORT,'IMMUTABLE_SUPPORT_AUDIT'); END;
CREATE TRIGGER IF NOT EXISTS trg_support_audit_no_delete BEFORE DELETE ON support_audit_events BEGIN SELECT RAISE(ABORT,'IMMUTABLE_SUPPORT_AUDIT'); END;
CREATE TABLE IF NOT EXISTS player_account_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id), theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','light')),
  locale TEXT NOT NULL DEFAULT 'pt-BR' CHECK (locale IN ('pt-BR','en-US')),
  avatar_style TEXT NOT NULL DEFAULT 'initials' CHECK (avatar_style IN ('initials','emerald','gold')),
  sound_enabled INTEGER NOT NULL DEFAULT 1, music_enabled INTEGER NOT NULL DEFAULT 1, sfx_enabled INTEGER NOT NULL DEFAULT 1,
  master_volume REAL NOT NULL DEFAULT 0.55 CHECK (master_volume >= 0 AND master_volume <= 1),
  graphics_quality TEXT NOT NULL DEFAULT 'high' CHECK (graphics_quality IN ('high','eco')),
  reduced_motion INTEGER NOT NULL DEFAULT 0, favorite_ids_json TEXT NOT NULL DEFAULT '[]', recent_game_ids_json TEXT NOT NULL DEFAULT '[]',
  notify_support_reply INTEGER NOT NULL DEFAULT 1, notify_ticket_status INTEGER NOT NULL DEFAULT 1,
  notify_security INTEGER NOT NULL DEFAULT 1, notify_account INTEGER NOT NULL DEFAULT 1, notify_institutional INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS player_avatars (
  user_id TEXT PRIMARY KEY REFERENCES users(id), storage_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/webp','image/png','image/jpeg')),
  byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 2097152),
  sha256 TEXT NOT NULL, width INTEGER NOT NULL DEFAULT 256, height INTEGER NOT NULL DEFAULT 256,
  version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS player_notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  type TEXT NOT NULL CHECK (type IN ('SUPPORT_REPLY','TICKET_STATUS','SECURITY_CHANGE','ACCOUNT_UPDATE','INSTITUTIONAL_NOTICE')),
  title TEXT NOT NULL, body TEXT NOT NULL, href TEXT NOT NULL DEFAULT '/account/notifications',
  status TEXT NOT NULL DEFAULT 'UNREAD' CHECK (status IN ('UNREAD','READ','ARCHIVED')),
  related_ticket_id TEXT REFERENCES support_tickets(id) ON DELETE SET NULL,
  dedup_key TEXT, created_at TEXT NOT NULL, read_at TEXT, archived_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_player_notif_user_status ON player_notifications(user_id, status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_player_notif_dedup ON player_notifications(user_id, dedup_key) WHERE dedup_key IS NOT NULL;
`;

function loadSql(): string {
  const candidates = [
    path.resolve(process.cwd(), "src/db/migrations/player-services-01.sql"),
    path.resolve(process.cwd(), "apps/backoffice/src/db/migrations/player-services-01.sql"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return fs.readFileSync(p, "utf8");
  }
  return FALLBACK_SQL;
}

/** Garante as tabelas independentes de Suporte, Preferências, Avatar e Notificações sem tocar em schema.ts/bootstrap.ts. */
export function ensurePlayerServicesSchema(db: DatabaseSync): void {
  if (migratedConnections.has(db)) return;
  const hasTable = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'support_tickets'")
    .get();
  if (!hasTable) {
    const sql = loadSql();
    runInTransaction(db, () => {
      db.exec(sql);
      db.prepare("INSERT OR IGNORE INTO player_services_migrations (id, applied_at) VALUES (?, ?)")
        .run(MIGRATION_ID, new Date().toISOString());
    });
  }
  migratedConnections.add(db);
}
