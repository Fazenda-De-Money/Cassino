import crypto from "node:crypto";
import type { Role } from "@/lib/types";

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  jti: string;
  role: Role;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

const ISSUER = "igaming-core-pam";
const AUDIENCE = "igaming-core-api";

const GLOBAL_EPHEMERAL_KEY = "__igcEphemeralJwtKey";

function getJwtSecret(): Buffer {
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

export function signAccessToken(
  claims: Omit<AccessTokenPayload, "iss" | "aud" | "iat" | "exp">,
  ttlSeconds = 900,
): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload: AccessTokenPayload = {
    ...claims,
    iss: ISSUER,
    aud: AUDIENCE,
    iat: now,
    exp: now + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signingInput = `${header}.${body}`;
  const sig = crypto.createHmac("sha256", getJwtSecret()).update(signingInput).digest("base64url");
  return `${signingInput}.${sig}`;
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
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
      .createHmac("sha256", getJwtSecret())
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const providedSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Partial<AccessTokenPayload>;
    const now = Math.floor(Date.now() / 1000);
    if (
      payload.iss !== ISSUER ||
      payload.aud !== AUDIENCE ||
      typeof payload.sub !== "string" ||
      typeof payload.sid !== "string" ||
      typeof payload.jti !== "string" ||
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
