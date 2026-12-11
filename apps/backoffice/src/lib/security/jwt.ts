import crypto from "node:crypto";
import type { Role } from "@/lib/types";

export type SessionContext = "ADMIN" | "PLAYER";

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  jti: string;
  role: Role;
  scope: SessionContext;
  iss: string;
  aud: string;
  iat: number;
  nbf: number;
  exp: number;
}

export const SESSION_TOKEN_CLAIMS: Record<SessionContext, { issuer: string; audience: string }> = {
  ADMIN: {
    issuer: "core-zero-pam-admin",
    audience: "core-zero-admin-api",
  },
  PLAYER: {
    issuer: "core-zero-pam-player",
    audience: "core-zero-player-bff",
  },
};

const GLOBAL_EPHEMERAL_KEY = "__igcEphemeralJwtKey";

function getBaseJwtSecret(): Buffer {
  const raw = process.env.IGC_JWT_SECRET;
  if (raw && raw.trim().length > 0) {
    if (raw.length < 32) {
      throw new Error("IGC_JWT_SECRET_TOO_SHORT");
    }
    return crypto.createHash("sha256").update(raw).digest();
  }

  if (process.env.NODE_ENV === "production" && process.env.IGC_ALLOW_EPHEMERAL_LAB_SECRET !== "true") {
    throw new Error("IGC_JWT_SECRET_REQUIRED_IN_PRODUCTION");
  }

  const g = globalThis as Record<string, unknown>;
  if (!(g[GLOBAL_EPHEMERAL_KEY] instanceof Buffer)) {
    g[GLOBAL_EPHEMERAL_KEY] = crypto.randomBytes(32);
  }
  return g[GLOBAL_EPHEMERAL_KEY] as Buffer;
}

function getContextJwtKey(context: SessionContext): Buffer {
  const override = context === "ADMIN" ? process.env.IGC_ADMIN_JWT_SECRET : process.env.IGC_PLAYER_JWT_SECRET;
  if (override && override.trim().length >= 32) {
    return crypto.createHash("sha256").update(override.trim()).digest();
  }
  // Separação criptográfica de chaves HMAC entre contextos ADMIN e PLAYER.
  return crypto.createHash("sha256").update(getBaseJwtSecret()).update(`:corezero:${context}:v1`).digest();
}

export function signAccessToken(
  claims: Omit<AccessTokenPayload, "iss" | "aud" | "scope" | "iat" | "nbf" | "exp">,
  ttlSeconds = 900,
  context: SessionContext = "ADMIN",
): string {
  const now = Math.floor(Date.now() / 1000);
  const { issuer, audience } = SESSION_TOKEN_CLAIMS[context];
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload: AccessTokenPayload = {
    ...claims,
    scope: context,
    iss: issuer,
    aud: audience,
    iat: now,
    nbf: now,
    exp: now + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signingInput = `${header}.${body}`;
  const sig = crypto.createHmac("sha256", getContextJwtKey(context)).update(signingInput).digest("base64url");
  return `${signingInput}.${sig}`;
}

export function verifyAccessToken(
  token: string,
  expectedContext: SessionContext = "ADMIN",
): AccessTokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    if (!headerB64 || !payloadB64 || !sigB64) return null;

    const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8")) as {
      alg?: unknown;
      typ?: unknown;
    };
    if (header.alg !== "HS256" || header.typ !== "JWT") {
      return null;
    }

    const expectedSig = crypto
      .createHmac("sha256", getContextJwtKey(expectedContext))
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const providedSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return null;
    }

    const { issuer, audience } = SESSION_TOKEN_CLAIMS[expectedContext];
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Partial<AccessTokenPayload>;
    const now = Math.floor(Date.now() / 1000);
    if (
      payload.iss !== issuer ||
      payload.aud !== audience ||
      payload.scope !== expectedContext ||
      typeof payload.sub !== "string" ||
      typeof payload.sid !== "string" ||
      typeof payload.jti !== "string" ||
      typeof payload.nbf !== "number" ||
      payload.nbf > now + 30 ||
      typeof payload.exp !== "number" ||
      payload.exp <= now
    ) {
      return null;
    }
    return payload as AccessTokenPayload;
  } catch {
    return null;
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function randomTokenHex(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}
