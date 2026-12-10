import { getDb, runInTransaction } from "@/db";
import { ensurePlayerServicesSchema } from "@/db/migrations/player-services-01";
import { logAuditEvent } from "@/lib/security/audit";
import { ServiceError } from "@/lib/services/auth-service";
import {
  AVATAR_MAX_BYTES,
  deletePrivateFile,
  readPrivateFile,
  savePrivateFile,
  validateStoredUpload,
} from "@/lib/support/file-storage";
import type { AuthenticatedActor } from "@/lib/types";

export interface PlayerAvatarMeta {
  hasAvatar: boolean;
  mimeType: string | null;
  byteSize: number | null;
  width: number | null;
  height: number | null;
  version: number;
  updatedAt: string | null;
}

export function getPlayerAvatarMeta(userId: string): PlayerAvatarMeta {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const row = db
    .prepare("SELECT mime_type, byte_size, width, height, version, updated_at FROM player_avatars WHERE user_id = ?")
    .get(userId) as
    | { mime_type: string; byte_size: number; width: number; height: number; version: number; updated_at: string }
    | undefined;
  if (!row) {
    return { hasAvatar: false, mimeType: null, byteSize: null, width: null, height: null, version: 0, updatedAt: null };
  }
  return {
    hasAvatar: true,
    mimeType: row.mime_type,
    byteSize: row.byte_size,
    width: row.width,
    height: row.height,
    version: row.version,
    updatedAt: row.updated_at,
  };
}

export function readPlayerAvatarBinary(userId: string) {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const row = db
    .prepare("SELECT storage_key, mime_type, version FROM player_avatars WHERE user_id = ?")
    .get(userId) as { storage_key: string; mime_type: string; version: number } | undefined;
  if (!row) {
    throw new ServiceError(404, "AVATAR_NOT_FOUND", "Nenhum avatar cadastrado para esta conta.");
  }
  return {
    buffer: readPrivateFile(row.storage_key),
    mimeType: row.mime_type,
    version: row.version,
  };
}

export function savePlayerAvatar(input: {
  actor: AuthenticatedActor;
  buffer: Buffer;
  declaredMime?: string;
  width?: number;
  height?: number;
  ipHash: string;
}): PlayerAvatarMeta {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const validated = validateStoredUpload(input.buffer, {
    allowPdf: false,
    maxBytes: AVATAR_MAX_BYTES,
    declaredMime: input.declaredMime,
  });

  const prev = db
    .prepare("SELECT storage_key FROM player_avatars WHERE user_id = ?")
    .get(input.actor.id) as { storage_key: string } | undefined;

  const newKey = savePrivateFile(input.buffer, validated.ext);
  const now = new Date().toISOString();
  const width = Math.min(1024, Math.max(32, Math.round(input.width ?? 256)));
  const height = Math.min(1024, Math.max(32, Math.round(input.height ?? 256)));

  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO player_avatars (user_id, storage_key, mime_type, byte_size, sha256, width, height, version, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         storage_key = excluded.storage_key,
         mime_type = excluded.mime_type,
         byte_size = excluded.byte_size,
         sha256 = excluded.sha256,
         width = excluded.width,
         height = excluded.height,
         version = player_avatars.version + 1,
         updated_at = excluded.updated_at`,
    ).run(input.actor.id, newKey, validated.mimeType, input.buffer.length, validated.sha256, width, height, now);

    logAuditEvent(db, {
      actorId: input.actor.id,
      actorRole: input.actor.role,
      sessionId: input.actor.sessionId,
      action: "PLAYER_AVATAR_SAVED",
      resourceType: "player_avatars",
      resourceId: input.actor.id,
      outcome: "SUCCESS",
      ipHash: input.ipHash,
      after: { mimeType: validated.mimeType, byteSize: input.buffer.length },
    });
  });

  if (prev?.storage_key) {
    deletePrivateFile(prev.storage_key);
  }
  return getPlayerAvatarMeta(input.actor.id);
}

export function removePlayerAvatar(actor: AuthenticatedActor, ipHash: string): PlayerAvatarMeta {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const prev = db
    .prepare("SELECT storage_key FROM player_avatars WHERE user_id = ?")
    .get(actor.id) as { storage_key: string } | undefined;

  runInTransaction(db, () => {
    db.prepare("DELETE FROM player_avatars WHERE user_id = ?").run(actor.id);
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PLAYER_AVATAR_REMOVED",
      resourceType: "player_avatars",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
    });
  });

  if (prev?.storage_key) {
    deletePrivateFile(prev.storage_key);
  }
  return getPlayerAvatarMeta(actor.id);
}
