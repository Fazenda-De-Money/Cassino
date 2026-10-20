import type { DatabaseSync } from "node:sqlite";

export interface RateLimitStatus {
  allowed: boolean;
  retryAfterSeconds: number;
  attempts: number;
}

export function getRateLimitConfig(db: DatabaseSync): { maxAttempts: number; lockoutMinutes: number } {
  const rows = db
    .prepare("SELECT key, value FROM env_settings WHERE key IN ('brute_force_max_attempts', 'brute_force_lockout_minutes')")
    .all() as Array<{ key: string; value: string }>;
  const map = Object.fromEntries(rows.map((r) => [r.key, Number(r.value)]));
  return {
    maxAttempts: Number.isFinite(map.brute_force_max_attempts) && map.brute_force_max_attempts > 0 ? map.brute_force_max_attempts : 5,
    lockoutMinutes: Number.isFinite(map.brute_force_lockout_minutes) && map.brute_force_lockout_minutes > 0 ? map.brute_force_lockout_minutes : 15,
  };
}

export function checkRateLimit(db: DatabaseSync, bucketKey: string): RateLimitStatus {
  const row = db
    .prepare("SELECT attempts, window_started_at, locked_until FROM rate_limit_buckets WHERE bucket_key = ?")
    .get(bucketKey) as { attempts: number; window_started_at: string; locked_until: string | null } | undefined;
  if (!row) {
    return { allowed: true, retryAfterSeconds: 0, attempts: 0 };
  }
  const now = Date.now();
  if (row.locked_until) {
    const lockedMs = Date.parse(row.locked_until);
    if (lockedMs > now) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((lockedMs - now) / 1000)),
        attempts: row.attempts,
      };
    }
    // Lockout expired -> reset bucket
    db.prepare("DELETE FROM rate_limit_buckets WHERE bucket_key = ?").run(bucketKey);
    return { allowed: true, retryAfterSeconds: 0, attempts: 0 };
  }
  return { allowed: true, retryAfterSeconds: 0, attempts: row.attempts };
}

export function recordRateLimitFailure(
  db: DatabaseSync,
  bucketKey: string,
  maxAttemptsMultiplier = 1,
): { locked: boolean; attempts: number; retryAfterSeconds: number } {
  const { maxAttempts, lockoutMinutes } = getRateLimitConfig(db);
  const effectiveMax = maxAttempts * Math.max(1, maxAttemptsMultiplier);
  const now = new Date();
  const nowIso = now.toISOString();
  const row = db
    .prepare("SELECT attempts, window_started_at FROM rate_limit_buckets WHERE bucket_key = ?")
    .get(bucketKey) as { attempts: number; window_started_at: string } | undefined;

  const windowExpired = !row || now.getTime() - Date.parse(row.window_started_at) > 15 * 60 * 1000;
  const nextAttempts = windowExpired ? 1 : row.attempts + 1;
  const windowStart = windowExpired ? nowIso : row.window_started_at;
  const locked = nextAttempts >= effectiveMax;
  const lockedUntil = locked ? new Date(now.getTime() + lockoutMinutes * 60 * 1000).toISOString() : null;

  db.prepare(
    `INSERT INTO rate_limit_buckets (bucket_key, attempts, window_started_at, locked_until)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(bucket_key) DO UPDATE SET
       attempts = excluded.attempts,
       window_started_at = excluded.window_started_at,
       locked_until = excluded.locked_until`,
  ).run(bucketKey, nextAttempts, windowStart, lockedUntil);

  return {
    locked,
    attempts: nextAttempts,
    retryAfterSeconds: locked ? lockoutMinutes * 60 : 0,
  };
}

export function clearRateLimit(db: DatabaseSync, bucketKey: string): void {
  db.prepare("DELETE FROM rate_limit_buckets WHERE bucket_key = ?").run(bucketKey);
}
