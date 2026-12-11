import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { logAuditEvent } from "@/lib/security/audit";
import { ServiceError } from "@/lib/services/auth-service";
import type { AuthenticatedActor } from "@/lib/types";
import { assertAssetsUsable, ensureCmsAssetSchema, revokedAssetIds } from "./assets";
import { type ContentStatus, type ContentType, type Schedule, diffPayloads, parsePayload, referencedAssetIds } from "./model";

export interface CmsVersionRow {
  id: string;
  item_id: string;
  version: number;
  status: ContentStatus;
  title: string;
  description: string;
  position: number;
  payload_json: string;
  checksum: string;
  schedule_start: string | null;
  schedule_end: string | null;
  author_id: string;
  updated_by: string;
  change_reason: string | null;
  based_on_version: number | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_by: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CmsItemRow {
  id: string;
  type: ContentType;
  created_by: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  published_version: number | null;
}

const OPEN_STATUSES: ContentStatus[] = ["DRAFT", "PENDING_REVIEW", "APPROVED"];

let schemaReady = new WeakSet<DatabaseSync>();

/** Migração aditiva e idempotente: só cria tabelas `cms_*`; nunca altera tabelas existentes do PAM. */
export function ensureCmsSchema(db: DatabaseSync): void {
  if (schemaReady.has(db)) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS cms_items (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      archived_at TEXT,
      published_version INTEGER
    );
    CREATE TABLE IF NOT EXISTS cms_versions (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES cms_items(id),
      version INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('DRAFT','PENDING_REVIEW','APPROVED','PUBLISHED','ARCHIVED')),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      position INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      checksum TEXT NOT NULL,
      schedule_start TEXT,
      schedule_end TEXT,
      author_id TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      change_reason TEXT,
      based_on_version INTEGER,
      reviewed_by TEXT,
      reviewed_at TEXT,
      published_by TEXT,
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (item_id, version)
    );
    CREATE INDEX IF NOT EXISTS idx_cms_versions_status ON cms_versions(status, item_id);
    CREATE INDEX IF NOT EXISTS idx_cms_items_type ON cms_items(type, archived_at);
  `);
  ensureCmsAssetSchema(db);
  schemaReady.add(db);
}

export function resetCmsSchemaCacheForTests(): void {
  schemaReady = new WeakSet<DatabaseSync>();
}

function tx<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

const now = () => new Date().toISOString();
const checksumOf = (v: unknown) => crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");

export interface DraftInput {
  title: string;
  description: string;
  position: number;
  payload: unknown;
  schedule?: Schedule;
  reason?: string;
}

export interface Ctx {
  actor: AuthenticatedActor;
  ipHash: string;
}

function audit(db: DatabaseSync, ctx: Ctx, action: string, itemId: string, outcome: "SUCCESS" | "DENIED", extra: {
  justification?: string | null;
  before?: unknown;
  after?: unknown;
}) {
  logAuditEvent(db, {
    actorId: ctx.actor.id,
    actorRole: ctx.actor.role,
    sessionId: ctx.actor.sessionId,
    action,
    resourceType: "cms_item",
    resourceId: itemId,
    outcome,
    justification: extra.justification ?? null,
    ipHash: ctx.ipHash,
    before: extra.before,
    after: extra.after,
  });
}

function getItemRow(db: DatabaseSync, id: string): CmsItemRow {
  const row = db.prepare("SELECT * FROM cms_items WHERE id = ?").get(id) as CmsItemRow | undefined;
  if (!row) throw new ServiceError(404, "CMS_ITEM_NOT_FOUND", "Conteúdo não encontrado.");
  return row;
}

function versions(db: DatabaseSync, itemId: string): CmsVersionRow[] {
  return db.prepare("SELECT * FROM cms_versions WHERE item_id = ? ORDER BY version DESC").all(itemId) as unknown as CmsVersionRow[];
}

function openVersion(db: DatabaseSync, itemId: string): CmsVersionRow | undefined {
  return versions(db, itemId).find((v) => OPEN_STATUSES.includes(v.status));
}

function validated(db: DatabaseSync, type: ContentType, input: DraftInput) {
  const title = input.title.trim();
  const description = input.description.trim();
  if (title.length < 3 || title.length > 80 || /[<>]/.test(title)) throw new ServiceError(400, "CMS_INVALID_TITLE", "Título inválido.");
  if (description.length > 240 || /[<>]/.test(description)) throw new ServiceError(400, "CMS_INVALID_DESCRIPTION", "Descrição inválida.");
  if (!Number.isInteger(input.position) || input.position < 0 || input.position > 999) {
    throw new ServiceError(400, "CMS_INVALID_POSITION", "Posição deve ser um inteiro entre 0 e 999.");
  }
  let payload: Record<string, unknown>;
  try {
    payload = parsePayload(type, input.payload);
  } catch (err) {
    const issues = (err as { issues?: { path: PropertyKey[]; message: string }[] }).issues ?? [];
    throw new ServiceError(400, "CMS_INVALID_PAYLOAD", "Conteúdo inválido.", {
      issues: issues.map((i) => ({ path: i.path.map(String).join("."), message: i.message })),
    });
  }
  assertAssetsUsable(db, type, payload);
  return { title, description, position: input.position, payload, schedule: input.schedule ?? {} };
}

function insertVersion(db: DatabaseSync, itemId: string, version: number, ctx: Ctx, v: ReturnType<typeof validated>, reason: string | null, basedOn: number | null) {
  const ts = now();
  db.prepare(
    `INSERT INTO cms_versions (id, item_id, version, status, title, description, position, payload_json, checksum,
       schedule_start, schedule_end, author_id, updated_by, change_reason, based_on_version, created_at, updated_at)
     VALUES (?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    `cmv_${crypto.randomUUID().replaceAll("-", "")}`, itemId, version, v.title, v.description, v.position,
    JSON.stringify(v.payload), checksumOf(v.payload), v.schedule.startAt ?? null, v.schedule.endAt ?? null,
    ctx.actor.id, ctx.actor.id, reason, basedOn, ts, ts,
  );
  db.prepare("UPDATE cms_items SET updated_at = ? WHERE id = ?").run(ts, itemId);
}

export function createContent(db: DatabaseSync, ctx: Ctx, type: ContentType, input: DraftInput) {
  ensureCmsSchema(db);
  const v = validated(db, type, input);
  const id = `cmi_${crypto.randomUUID().replaceAll("-", "")}`;
  return tx(db, () => {
    const ts = now();
    db.prepare("INSERT INTO cms_items (id, type, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").run(id, type, ctx.actor.id, ts, ts);
    insertVersion(db, id, 1, ctx, v, input.reason ?? null, null);
    audit(db, ctx, "CMS_CONTENT_CREATED", id, "SUCCESS", { justification: input.reason, after: { type, version: 1, status: "DRAFT", title: v.title } });
    return getContent(db, id);
  });
}

/** Edita o rascunho aberto; se não houver, cria a versão seguinte (a publicada continua no ar até nova publicação). */
export function saveDraft(db: DatabaseSync, ctx: Ctx, itemId: string, input: DraftInput) {
  ensureCmsSchema(db);
  const item = getItemRow(db, itemId);
  const v = validated(db, item.type, input);
  return tx(db, () => {
    const open = openVersion(db, itemId);
    if (open && open.status !== "DRAFT") {
      throw new ServiceError(409, "CMS_VERSION_LOCKED", `Versão ${open.version} está em ${open.status}; rejeite-a para voltar a editar.`);
    }
    if (open) {
      const before = JSON.parse(open.payload_json) as Record<string, unknown>;
      db.prepare(
        `UPDATE cms_versions SET title = ?, description = ?, position = ?, payload_json = ?, checksum = ?, schedule_start = ?,
           schedule_end = ?, updated_by = ?, change_reason = COALESCE(?, change_reason), updated_at = ? WHERE id = ?`,
      ).run(v.title, v.description, v.position, JSON.stringify(v.payload), checksumOf(v.payload), v.schedule.startAt ?? null,
        v.schedule.endAt ?? null, ctx.actor.id, input.reason ?? null, now(), open.id);
      audit(db, ctx, "CMS_DRAFT_UPDATED", itemId, "SUCCESS", {
        justification: input.reason,
        before: { version: open.version },
        after: { version: open.version, changes: diffPayloads(before, v.payload).map((d) => d.field) },
      });
    } else {
      const next = (versions(db, itemId)[0]?.version ?? 0) + 1;
      insertVersion(db, itemId, next, ctx, v, input.reason ?? null, null);
      audit(db, ctx, "CMS_DRAFT_CREATED", itemId, "SUCCESS", { justification: input.reason, after: { version: next, status: "DRAFT" } });
    }
    return getContent(db, itemId);
  });
}

export type TransitionAction = "submit" | "reject" | "approve" | "publish" | "archive";

/** Tabela de transições válidas; qualquer outra combinação é recusada pelo servidor. */
const TRANSITIONS: Record<Exclude<TransitionAction, "archive">, { from: ContentStatus; to: ContentStatus; checker: boolean }> = {
  submit: { from: "DRAFT", to: "PENDING_REVIEW", checker: false },
  reject: { from: "PENDING_REVIEW", to: "DRAFT", checker: true },
  approve: { from: "PENDING_REVIEW", to: "APPROVED", checker: true },
  publish: { from: "APPROVED", to: "PUBLISHED", checker: true },
};

export function transitionContent(db: DatabaseSync, ctx: Ctx, itemId: string, action: TransitionAction, reason: string | null) {
  try {
    return applyTransition(db, ctx, itemId, action, reason);
  } catch (err) {
    // Negativas são auditadas fora da transação revertida, para não se perderem no ROLLBACK.
    if (err instanceof ServiceError && err.status !== 404) {
      audit(db, ctx, `CMS_${action.toUpperCase()}_DENIED`, itemId, "DENIED", { after: { code: err.code } });
    }
    throw err;
  }
}

function applyTransition(db: DatabaseSync, ctx: Ctx, itemId: string, action: TransitionAction, reason: string | null) {
  ensureCmsSchema(db);
  const item = getItemRow(db, itemId);
  return tx(db, () => {
    const ts = now();
    if (action === "archive") {
      if (!reason || reason.trim().length < 10) throw new ServiceError(400, "CMS_REASON_REQUIRED", "Justificativa obrigatória (mín. 10 caracteres).");
      if (item.archived_at) throw new ServiceError(409, "CMS_ALREADY_ARCHIVED", "Conteúdo já arquivado.");
      const live = versions(db, itemId).find((v) => v.status === "PUBLISHED");
      if (live) db.prepare("UPDATE cms_versions SET status = 'ARCHIVED', updated_at = ? WHERE id = ?").run(ts, live.id);
      db.prepare("UPDATE cms_items SET archived_at = ?, published_version = NULL, updated_at = ? WHERE id = ?").run(ts, ts, itemId);
      audit(db, ctx, "CMS_CONTENT_ARCHIVED", itemId, "SUCCESS", { justification: reason, before: { publishedVersion: item.published_version }, after: { archived: true } });
      return getContent(db, itemId);
    }

    const rule = TRANSITIONS[action];
    const target = openVersion(db, itemId);
    if (!target || target.status !== rule.from) {
      throw new ServiceError(409, "CMS_INVALID_TRANSITION", `Transição "${action}" exige versão em ${rule.from}.`, { state: target?.status ?? null });
    }
    if (rule.checker && (target.author_id === ctx.actor.id || target.updated_by === ctx.actor.id)) {
      throw new ServiceError(403, "CMS_SELF_REVIEW_FORBIDDEN", "Autor ou editor da versão não pode revisar nem publicar a própria alteração.");
    }
    if (action === "reject" && (!reason || reason.trim().length < 10)) {
      throw new ServiceError(400, "CMS_REASON_REQUIRED", "Justificativa obrigatória para rejeitar (mín. 10 caracteres).");
    }
    if (action === "publish") {
      assertAssetsUsable(db, item.type, JSON.parse(target.payload_json) as Record<string, unknown>);
      db.prepare("UPDATE cms_versions SET status = 'ARCHIVED', updated_at = ? WHERE item_id = ? AND status = 'PUBLISHED'").run(ts, itemId);
      db.prepare("UPDATE cms_versions SET status = 'PUBLISHED', published_by = ?, published_at = ?, updated_at = ? WHERE id = ?").run(ctx.actor.id, ts, ts, target.id);
      db.prepare("UPDATE cms_items SET published_version = ?, archived_at = NULL, updated_at = ? WHERE id = ?").run(target.version, ts, itemId);
    } else {
      const reviewCols = action === "approve" || action === "reject" ? ", reviewed_by = ?, reviewed_at = ?" : "";
      const params: (string | number)[] = [rule.to, ts];
      if (reviewCols) params.push(ctx.actor.id, ts);
      db.prepare(`UPDATE cms_versions SET status = ?, updated_at = ?${reviewCols} WHERE id = ?`).run(...params, target.id);
    }
    audit(db, ctx, `CMS_VERSION_${rule.to === "DRAFT" ? "REJECTED" : rule.to}`, itemId, "SUCCESS", {
      justification: reason,
      before: { version: target.version, status: target.status, publishedVersion: item.published_version },
      after: { version: target.version, status: rule.to },
    });
    return getContent(db, itemId);
  });
}

/** Rollback = nova versão DRAFT com o conteúdo de uma versão anterior; passa de novo por revisão. Nada é apagado. */
export function rollbackContent(db: DatabaseSync, ctx: Ctx, itemId: string, toVersion: number, reason: string) {
  ensureCmsSchema(db);
  const item = getItemRow(db, itemId);
  if (!reason || reason.trim().length < 10) throw new ServiceError(400, "CMS_REASON_REQUIRED", "Justificativa obrigatória (mín. 10 caracteres).");
  return tx(db, () => {
    if (openVersion(db, itemId)) throw new ServiceError(409, "CMS_OPEN_VERSION_EXISTS", "Conclua ou rejeite a versão aberta antes do rollback.");
    const all = versions(db, itemId);
    const source = all.find((v) => v.version === toVersion);
    if (!source) throw new ServiceError(404, "CMS_VERSION_NOT_FOUND", "Versão de origem inexistente.");
    const v = validated(db, item.type, {
      title: source.title,
      description: source.description,
      position: source.position,
      payload: JSON.parse(source.payload_json),
      schedule: { startAt: source.schedule_start, endAt: source.schedule_end },
    });
    const next = all[0].version + 1;
    insertVersion(db, itemId, next, ctx, v, reason, source.version);
    audit(db, ctx, "CMS_ROLLBACK_DRAFT_CREATED", itemId, "SUCCESS", { justification: reason, before: { version: all[0].version }, after: { version: next, basedOn: source.version } });
    return getContent(db, itemId);
  });
}

export function getContent(db: DatabaseSync, itemId: string) {
  ensureCmsSchema(db);
  const item = getItemRow(db, itemId);
  const vs = versions(db, itemId).map((v) => ({ ...v, payload: JSON.parse(v.payload_json) as Record<string, unknown> }));
  return { ...item, status: deriveStatus(item, vs), versions: vs };
}

function deriveStatus(item: CmsItemRow, vs: CmsVersionRow[]): ContentStatus {
  if (item.archived_at && !vs.some((v) => OPEN_STATUSES.includes(v.status))) return "ARCHIVED";
  return vs.find((v) => OPEN_STATUSES.includes(v.status))?.status ?? (item.published_version ? "PUBLISHED" : "ARCHIVED");
}

export function listContent(db: DatabaseSync, type?: ContentType) {
  ensureCmsSchema(db);
  const items = (type
    ? db.prepare("SELECT * FROM cms_items WHERE type = ? ORDER BY updated_at DESC").all(type)
    : db.prepare("SELECT * FROM cms_items ORDER BY updated_at DESC").all()) as unknown as CmsItemRow[];
  return items.map((item) => {
    const vs = versions(db, item.id);
    const head = vs[0];
    return {
      ...item,
      status: deriveStatus(item, vs),
      title: head.title,
      description: head.description,
      position: head.position,
      latestVersion: head.version,
      authorId: head.author_id,
      scheduleStart: head.schedule_start,
      scheduleEnd: head.schedule_end,
    };
  });
}

export function diffVersions(db: DatabaseSync, itemId: string, a: number, b: number) {
  const vs = getContent(db, itemId).versions;
  const va = vs.find((v) => v.version === a);
  const vb = vs.find((v) => v.version === b);
  if (!va || !vb) throw new ServiceError(404, "CMS_VERSION_NOT_FOUND", "Versão inexistente.");
  const meta = (v: CmsVersionRow) => ({ title: v.title, description: v.description, position: v.position, scheduleStart: v.schedule_start, scheduleEnd: v.schedule_end });
  return { from: a, to: b, changes: diffPayloads({ ...meta(va), ...va.payload }, { ...meta(vb), ...vb.payload }) };
}

/** Somente versões PUBLISHED, item não arquivado e dentro da janela de agendamento. Nunca rascunhos. */
export function publishedSnapshot(db: DatabaseSync, at = new Date()) {
  ensureCmsSchema(db);
  const iso = at.toISOString();
  const rows = db
    .prepare(
      `SELECT i.id, i.type, v.version, v.title, v.position, v.payload_json, v.schedule_start, v.schedule_end, v.published_at
       FROM cms_items i JOIN cms_versions v ON v.item_id = i.id AND v.version = i.published_version
       WHERE i.archived_at IS NULL AND v.status = 'PUBLISHED'
         AND (v.schedule_start IS NULL OR v.schedule_start <= ?) AND (v.schedule_end IS NULL OR v.schedule_end > ?)
       ORDER BY i.type, v.position, v.published_at`,
    )
    .all(iso, iso) as { id: string; type: ContentType; version: number; title: string; position: number; payload_json: string; schedule_end: string | null; published_at: string }[];
  // Item que referencia imagem revogada sai do Player inteiro (fallback seguro), sem imagem quebrada.
  const revoked = revokedAssetIds(db);
  const items = rows
    .map((r) => ({ id: r.id, type: r.type, version: r.version, position: r.position, payload: JSON.parse(r.payload_json) as Record<string, unknown> }))
    .filter((i) => !referencedAssetIds(i.payload).some((a) => revoked.has(a)));
  const nextChange = rows.map((r) => r.schedule_end).filter(Boolean).sort()[0] ?? null;
  return { items, assetIds: [...new Set(items.flatMap((i) => referencedAssetIds(i.payload)))], etag: checksumOf(items).slice(0, 32), nextChange };
}
