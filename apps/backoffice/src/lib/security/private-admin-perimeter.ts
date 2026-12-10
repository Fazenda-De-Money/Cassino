import { NextResponse, type NextRequest } from "next/server";

const FINGERPRINT_RE = /^[0-9A-Fa-f:]{40,128}$/;

function timingSafeStrEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

export function isPrivateAdminPerimeterEnforced(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.IGC_REQUIRE_PRIVATE_ADMIN_PROXY === "true";
}

function hasValidInternalPlayerBffHeaders(req: Pick<NextRequest | Request, "headers">, env: NodeJS.ProcessEnv): boolean {
  if (req.headers.get("x-corezero-internal-client") !== "player-bff") return false;
  const expected = (env.PAM_INTERNAL_BFF_SECRET ?? "").trim();
  const provided = (req.headers.get("x-corezero-internal-auth") ?? "").trim();
  return expected.length >= 16 && provided.length > 0 && timingSafeStrEqual(provided, expected);
}

export type PerimeterCheckResult =
  | { ok: true; mode: "DISABLED" | "INTERNAL_PLAYER_BFF" | "MTLS_PROXY"; subject?: string }
  | { ok: false; reason: string };

/**
 * Exige que requisições administrativas cheguem pelo proxy reverso privado mTLS local,
 * validando segredo compartilhado do proxy e cabeçalhos de certificado cliente em tempo constante.
 */
export function verifyPrivateAdminPerimeter(
  req: Pick<NextRequest | Request, "headers">,
  env: NodeJS.ProcessEnv = process.env,
): PerimeterCheckResult {
  if (!isPrivateAdminPerimeterEnforced(env)) {
    return { ok: true, mode: "DISABLED" };
  }
  if (hasValidInternalPlayerBffHeaders(req, env)) {
    return { ok: true, mode: "INTERNAL_PLAYER_BFF" };
  }

  const expectedSecret = (env.IGC_ADMIN_PROXY_SHARED_SECRET ?? "").trim();
  if (expectedSecret.length < 32) {
    return { ok: false, reason: "ADMIN_PROXY_SECRET_NOT_CONFIGURED" };
  }

  const providedSecret = (req.headers.get("x-corezero-admin-proxy-auth") ?? "").trim();
  if (!providedSecret || !timingSafeStrEqual(providedSecret, expectedSecret)) {
    return { ok: false, reason: "ADMIN_PROXY_AUTH_MISSING_OR_INVALID" };
  }

  const subject = (req.headers.get("x-corezero-mtls-subject") ?? "").trim();
  const fingerprint = (req.headers.get("x-corezero-mtls-fingerprint") ?? "").trim();
  if (!subject || subject.length > 256 || !FINGERPRINT_RE.test(fingerprint)) {
    return { ok: false, reason: "ADMIN_MTLS_IDENTITY_MISSING" };
  }

  return { ok: true, mode: "MTLS_PROXY", subject };
}

export function requirePrivateAdminPerimeter(
  req: Pick<NextRequest | Request, "headers">,
  env: NodeJS.ProcessEnv = process.env,
): NextResponse | null {
  const res = verifyPrivateAdminPerimeter(req, env);
  if (res.ok) return null;
  return NextResponse.json(
    {
      error: {
        code: "PRIVATE_ADMIN_PERIMETER_REQUIRED",
        message: "Acesso administrativo privado exige proxy reverso mTLS autenticado.",
        reason: res.reason,
      },
    },
    { status: 403 },
  );
}
