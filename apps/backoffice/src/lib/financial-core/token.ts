import "server-only";
import crypto from "node:crypto";

export type FinancialCoreTokenRole = "player" | "service" | "admin";

export interface MintFinancialCoreTokenInput {
  secret: string;
  issuer: string;
  audience: string;
  subject: string;
  role: FinancialCoreTokenRole;
  scopes?: string[];
  ttlSeconds?: number;
}

const SUBJECT_RE = /^[a-zA-Z0-9._:-]{1,64}$/;

export function isValidFinancialCoreSubject(subject: string): boolean {
  return SUBJECT_RE.test(subject);
}

function b64Url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

/**
 * Emite JWT HS256 estritamente compatível com internal/auth/token.go do Financial Core.
 */
const EXPECTED_FINANCIAL_CORE_AUDIENCE = "core-zero-financial-core";

export function mintFinancialCoreToken(input: MintFinancialCoreTokenInput): string {
  if (!input.secret.trim()) {
    throw new Error("FINANCIAL_CORE_TOKEN_SECRET_MISSING");
  }
  if (input.audience !== EXPECTED_FINANCIAL_CORE_AUDIENCE) {
    throw new Error("FINANCIAL_CORE_AUDIENCE_FORBIDDEN");
  }
  if (!isValidFinancialCoreSubject(input.subject)) {
    throw new Error("FINANCIAL_CORE_INVALID_SUBJECT");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const ttlSec = Math.max(10, Math.min(300, Math.trunc(input.ttlSeconds ?? 60)));

  const header = b64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64Url(
    JSON.stringify({
      iss: input.issuer,
      aud: input.audience,
      sub: input.subject,
      role: input.role,
      scopes: input.scopes,
      jti: `fc_${crypto.randomUUID()}`,
      iat: nowSec,
      nbf: nowSec,
      exp: nowSec + ttlSec,
    }),
  );

  const signingInput = `${header}.${payload}`;
  const sig = crypto.createHmac("sha256", input.secret).update(signingInput).digest("base64url");
  return `${signingInput}.${sig}`;
}
