import { getDb, runInTransaction } from "@/db";
import { ensurePlayerServicesSchema } from "@/db/migrations/player-services-01";
import { logAuditEvent } from "@/lib/security/audit";
import type { AuthenticatedActor } from "@/lib/types";

export interface PlayerAccountPreferencesDto {
  theme: "dark" | "light";
  locale: "pt-BR" | "en-US";
  avatarStyle: "initials" | "emerald" | "gold";
  soundEnabled: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  masterVolume: number;
  graphicsQuality: "high" | "eco";
  reducedMotion: boolean;
  favoriteIds: string[];
  recentGameIds: string[];
  notifySupportReply: boolean;
  notifyTicketStatus: boolean;
  notifySecurity: boolean;
  notifyAccount: boolean;
  notifyInstitutional: boolean;
  updatedAt: string;
}

const SLUG_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function sanitizeSlugList(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === "string" && SLUG_RE.test(item)) {
      seen.add(item);
      if (seen.size >= max) break;
    }
  }
  return Array.from(seen);
}

function parseStoredList(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    return sanitizeSlugList(JSON.parse(raw), 50);
  } catch {
    return [];
  }
}

export function getPlayerPreferences(userId: string): PlayerAccountPreferencesDto {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const row = db
    .prepare("SELECT * FROM player_account_preferences WHERE user_id = ?")
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) {
    return {
      theme: "dark",
      locale: "pt-BR",
      avatarStyle: "initials",
      soundEnabled: true,
      musicEnabled: true,
      sfxEnabled: true,
      masterVolume: 0.55,
      graphicsQuality: "high",
      reducedMotion: false,
      favoriteIds: [],
      recentGameIds: [],
      notifySupportReply: true,
      notifyTicketStatus: true,
      notifySecurity: true,
      notifyAccount: true,
      notifyInstitutional: true,
      updatedAt: new Date(0).toISOString(),
    };
  }

  return {
    theme: row.theme === "light" ? "light" : "dark",
    locale: row.locale === "en-US" ? "en-US" : "pt-BR",
    avatarStyle: row.avatar_style === "emerald" || row.avatar_style === "gold" ? row.avatar_style : "initials",
    soundEnabled: Number(row.sound_enabled) === 1,
    musicEnabled: Number(row.music_enabled) === 1,
    sfxEnabled: Number(row.sfx_enabled) === 1,
    masterVolume: Number(row.master_volume ?? 0.55),
    graphicsQuality: row.graphics_quality === "eco" ? "eco" : "high",
    reducedMotion: Number(row.reduced_motion) === 1,
    favoriteIds: parseStoredList(row.favorite_ids_json as string | undefined),
    recentGameIds: parseStoredList(row.recent_game_ids_json as string | undefined),
    notifySupportReply: Number(row.notify_support_reply) === 1,
    notifyTicketStatus: Number(row.notify_ticket_status) === 1,
    notifySecurity: Number(row.notify_security) === 1,
    notifyAccount: Number(row.notify_account) === 1,
    notifyInstitutional: Number(row.notify_institutional) === 1,
    updatedAt: String(row.updated_at),
  };
}

export function updatePlayerPreferences(
  actor: AuthenticatedActor,
  patch: Partial<Omit<PlayerAccountPreferencesDto, "updatedAt">>,
  ipHash: string,
): PlayerAccountPreferencesDto {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const current = getPlayerPreferences(actor.id);
  const next: PlayerAccountPreferencesDto = {
    theme: patch.theme ?? current.theme,
    locale: patch.locale ?? current.locale,
    avatarStyle: patch.avatarStyle ?? current.avatarStyle,
    soundEnabled: patch.soundEnabled ?? current.soundEnabled,
    musicEnabled: patch.musicEnabled ?? current.musicEnabled,
    sfxEnabled: patch.sfxEnabled ?? current.sfxEnabled,
    masterVolume:
      typeof patch.masterVolume === "number"
        ? Math.min(1, Math.max(0, Math.round(patch.masterVolume * 100) / 100))
        : current.masterVolume,
    graphicsQuality: patch.graphicsQuality ?? current.graphicsQuality,
    reducedMotion: patch.reducedMotion ?? current.reducedMotion,
    favoriteIds: patch.favoriteIds ? sanitizeSlugList(patch.favoriteIds, 50) : current.favoriteIds,
    recentGameIds: patch.recentGameIds ? sanitizeSlugList(patch.recentGameIds, 24) : current.recentGameIds,
    notifySupportReply: patch.notifySupportReply ?? current.notifySupportReply,
    notifyTicketStatus: patch.notifyTicketStatus ?? current.notifyTicketStatus,
    notifySecurity: patch.notifySecurity ?? current.notifySecurity,
    notifyAccount: patch.notifyAccount ?? current.notifyAccount,
    notifyInstitutional: patch.notifyInstitutional ?? current.notifyInstitutional,
    updatedAt: new Date().toISOString(),
  };

  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO player_account_preferences (
        user_id, theme, locale, avatar_style, sound_enabled, music_enabled, sfx_enabled,
        master_volume, graphics_quality, reduced_motion, favorite_ids_json, recent_game_ids_json,
        notify_support_reply, notify_ticket_status, notify_security, notify_account, notify_institutional, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        theme = excluded.theme,
        locale = excluded.locale,
        avatar_style = excluded.avatar_style,
        sound_enabled = excluded.sound_enabled,
        music_enabled = excluded.music_enabled,
        sfx_enabled = excluded.sfx_enabled,
        master_volume = excluded.master_volume,
        graphics_quality = excluded.graphics_quality,
        reduced_motion = excluded.reduced_motion,
        favorite_ids_json = excluded.favorite_ids_json,
        recent_game_ids_json = excluded.recent_game_ids_json,
        notify_support_reply = excluded.notify_support_reply,
        notify_ticket_status = excluded.notify_ticket_status,
        notify_security = excluded.notify_security,
        notify_account = excluded.notify_account,
        notify_institutional = excluded.notify_institutional,
        updated_at = excluded.updated_at`,
    ).run(
      actor.id,
      next.theme,
      next.locale,
      next.avatarStyle,
      next.soundEnabled ? 1 : 0,
      next.musicEnabled ? 1 : 0,
      next.sfxEnabled ? 1 : 0,
      next.masterVolume,
      next.graphicsQuality,
      next.reducedMotion ? 1 : 0,
      JSON.stringify(next.favoriteIds),
      JSON.stringify(next.recentGameIds),
      next.notifySupportReply ? 1 : 0,
      next.notifyTicketStatus ? 1 : 0,
      next.notifySecurity ? 1 : 0,
      next.notifyAccount ? 1 : 0,
      next.notifyInstitutional ? 1 : 0,
      next.updatedAt,
    );

    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "PLAYER_PREFERENCES_UPDATED",
      resourceType: "player_account_preferences",
      resourceId: actor.id,
      outcome: "SUCCESS",
      ipHash,
    });
  });

  return next;
}
