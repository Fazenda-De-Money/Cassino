import crypto from "node:crypto";
import { getDb, runInTransaction } from "@/db";
import { logAuditEvent } from "@/lib/security/audit";
import { getAllowedBackofficeHostnames } from "@/lib/security/csrf";
import { assertSafeText } from "@/lib/security/sanitize";
import { verifyWebAuthnAssertion, verifyWebAuthnRegistration, WebAuthnError } from "@/lib/security/webauthn";
import { ServiceError } from "@/lib/services/auth/session-tokens";
import type { AuthenticatedActor } from "@/lib/types";

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export function resolveAdminWebAuthnRp(originHeader: string | null, hostHeader: string | null): { origin: string; rpId: string } {
  const allowed = getAllowedBackofficeHostnames();
  let candidateOrigin = (originHeader ?? "").trim();
  if (!candidateOrigin && hostHeader) {
    const cleanHost = hostHeader.trim();
    candidateOrigin = cleanHost.startsWith("localhost") || cleanHost.includes(".localhost") ? `http://${cleanHost}` : `https://${cleanHost}`;
  }
  if (!candidateOrigin) throw new ServiceError(400, "WEBAUTHN_ORIGIN_REQUIRED", "Origem WebAuthn obrigatória.");
  let parsed: URL;
  try {
    parsed = new URL(candidateOrigin);
  } catch {
    throw new ServiceError(400, "WEBAUTHN_INVALID_ORIGIN", "Origem WebAuthn inválida.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!allowed.has(hostname)) {
    throw new ServiceError(403, "WEBAUTHN_ORIGIN_FORBIDDEN", "Domínio WebAuthn não autorizado para o Backoffice.");
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.startsWith("[")) {
    throw new ServiceError(400, "WEBAUTHN_DOMAIN_REQUIRED", "WebAuthn exige domínio autorizado (localhost ou admin.localhost), não IP literal.");
  }
  return { origin: parsed.origin, rpId: hostname };
}

export function listAdminWebAuthnCredentials(userId: string) {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, credential_id, algorithm, sign_count, transports_json, label, created_at, last_used_at, revoked_at
       FROM admin_webauthn_credentials WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(userId);
}

export function createAdminRegistrationOptions(actor: AuthenticatedActor, origin: string, rpId: string, ipHash: string) {
  const db = getDb();
  const challenge = crypto.randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS).toISOString();

  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO webauthn_challenges (id, user_id, purpose, challenge, expected_origin, expected_rp_id, expires_at, created_at)
       VALUES (?, ?, 'REGISTER', ?, ?, ?, ?, ?)`,
    ).run(`wac_${crypto.randomUUID()}`, actor.id, challenge, origin, rpId, expiresAt, now.toISOString());
  });

  const existing = db
    .prepare("SELECT credential_id FROM admin_webauthn_credentials WHERE user_id = ? AND revoked_at IS NULL")
    .all(actor.id) as Array<{ credential_id: string }>;

  logAuditEvent(db, {
    actorId: actor.id,
    actorRole: actor.role,
    sessionId: actor.sessionId,
    action: "ADMIN_WEBAUTHN_REGISTER_OPTIONS",
    resourceType: "webauthn",
    outcome: "SUCCESS",
    ipHash,
  });

  return {
    challenge,
    rp: { name: "Core Zero Backoffice Admin", id: rpId },
    user: {
      id: Buffer.from(actor.id, "utf8").toString("base64url"),
      name: actor.email,
      displayName: actor.displayName,
    },
    pubKeyCredParams: [
      { type: "public-key", alg: -7 },
      { type: "public-key", alg: -257 },
    ],
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
    excludeCredentials: existing.map((e) => ({ id: e.credential_id, type: "public-key" as const })),
    timeout: 60000,
    attestation: "none" as const,
  };
}

function consumeWebAuthnChallenge(userId: string, purpose: "REGISTER" | "AUTHENTICATE", clientDataJSON: string) {
  const db = getDb();
  let challengeFromClient: string | undefined;
  try {
    const parsed = JSON.parse(Buffer.from(clientDataJSON, "base64url").toString("utf8")) as { challenge?: string };
    challengeFromClient = parsed.challenge;
  } catch {
    throw new ServiceError(400, "INVALID_CLIENT_DATA", "clientDataJSON inválido.");
  }
  const row = db
    .prepare(
      `SELECT id, user_id, purpose, challenge, expected_origin, expected_rp_id, expires_at, used_at
       FROM webauthn_challenges WHERE challenge = ? AND user_id = ? AND purpose = ?`,
    )
    .get(challengeFromClient ?? "", userId, purpose) as
    | { id: string; user_id: string; purpose: string; challenge: string; expected_origin: string; expected_rp_id: string; expires_at: string; used_at: string | null }
    | undefined;

  if (!row || row.used_at !== null || Date.parse(row.expires_at) <= Date.now()) {
    throw new ServiceError(401, "INVALID_WEBAUTHN_CHALLENGE", "Desafio WebAuthn inválido, expirado ou já utilizado.");
  }
  // Consumo atômico fora da transação de verificação para que falhas criptográficas não reabilitem replay.
  const consumed = db
    .prepare("UPDATE webauthn_challenges SET used_at = ? WHERE id = ? AND used_at IS NULL")
    .run(new Date().toISOString(), row.id);
  if (Number(consumed.changes) !== 1) {
    throw new ServiceError(401, "INVALID_WEBAUTHN_CHALLENGE", "Desafio WebAuthn já consumido.");
  }
  return row;
}

export function verifyAdminRegistration(
  actor: AuthenticatedActor,
  input: { clientDataJSON: string; attestationObject: string; label?: string; transports?: string[] },
  ipHash: string,
) {
  const db = getDb();
  const label = assertSafeText(input.label || "Chave Admin PoC", "label");
  const ch = consumeWebAuthnChallenge(actor.id, "REGISTER", input.clientDataJSON);

  try {
    return runInTransaction(db, () => {
      const verified = verifyWebAuthnRegistration({
        clientDataJSON: input.clientDataJSON,
        attestationObject: input.attestationObject,
        expectedChallenge: ch.challenge,
        expectedOrigin: ch.expected_origin,
        expectedRpId: ch.expected_rp_id,
      });

      const id = `wak_${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO admin_webauthn_credentials (id, user_id, credential_id, public_key_jwk, algorithm, sign_count, transports_json, label, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        actor.id,
        verified.credentialId,
        JSON.stringify(verified.publicKeyJwk),
        verified.algorithm,
        verified.signCount,
        JSON.stringify(input.transports ?? []),
        label,
        now,
      );

      logAuditEvent(db, {
        actorId: actor.id,
        actorRole: actor.role,
        sessionId: actor.sessionId,
        action: "ADMIN_WEBAUTHN_REGISTERED",
        resourceType: "admin_webauthn_credentials",
        resourceId: id,
        outcome: "SUCCESS",
        ipHash,
        after: { algorithm: verified.algorithm, label },
      });
      return { id, credentialId: verified.credentialId, algorithm: verified.algorithm, label };
    });
  } catch (err) {
    if (err instanceof WebAuthnError) {
      logAuditEvent(db, {
        actorId: actor.id,
        actorRole: actor.role,
        sessionId: actor.sessionId,
        action: "ADMIN_WEBAUTHN_FAILED",
        resourceType: "webauthn",
        outcome: "DENIED",
        ipHash,
        after: { phase: "REGISTER", code: err.code },
      });
      throw new ServiceError(403, err.code, err.message);
    }
    throw err;
  }
}

export function createAdminAuthenticationOptions(actor: AuthenticatedActor, origin: string, rpId: string) {
  const db = getDb();
  const creds = db
    .prepare("SELECT credential_id FROM admin_webauthn_credentials WHERE user_id = ? AND revoked_at IS NULL")
    .all(actor.id) as Array<{ credential_id: string }>;
  if (creds.length === 0) {
    throw new ServiceError(404, "WEBAUTHN_CREDENTIALS_NOT_FOUND", "Nenhuma credencial WebAuthn registrada para este operador.");
  }
  const challenge = crypto.randomBytes(32).toString("base64url");
  const now = new Date();
  db.prepare(
    `INSERT INTO webauthn_challenges (id, user_id, purpose, challenge, expected_origin, expected_rp_id, expires_at, created_at)
     VALUES (?, ?, 'AUTHENTICATE', ?, ?, ?, ?, ?)`,
  ).run(`wac_${crypto.randomUUID()}`, actor.id, challenge, origin, rpId, new Date(now.getTime() + CHALLENGE_TTL_MS).toISOString(), now.toISOString());

  return {
    challenge,
    rpId,
    allowCredentials: creds.map((c) => ({ id: c.credential_id, type: "public-key" as const })),
    userVerification: "required" as const,
    timeout: 60000,
  };
}

export function verifyAdminAuthentication(
  actor: AuthenticatedActor,
  input: { credentialId: string; clientDataJSON: string; authenticatorData: string; signature: string },
  ipHash: string,
) {
  const db = getDb();
  const ch = consumeWebAuthnChallenge(actor.id, "AUTHENTICATE", input.clientDataJSON);
  try {
    return runInTransaction(db, () => {
      const cred = db
        .prepare("SELECT id, public_key_jwk, sign_count, revoked_at FROM admin_webauthn_credentials WHERE user_id = ? AND credential_id = ?")
        .get(actor.id, input.credentialId) as
        | { id: string; public_key_jwk: string; sign_count: number; revoked_at: string | null }
        | undefined;
      if (!cred || cred.revoked_at !== null) {
        throw new ServiceError(403, "WEBAUTHN_CREDENTIAL_INVALID", "Credencial WebAuthn não encontrada ou revogada.");
      }

      const { newSignCount } = verifyWebAuthnAssertion({
        clientDataJSON: input.clientDataJSON,
        authenticatorData: input.authenticatorData,
        signature: input.signature,
        expectedChallenge: ch.challenge,
        expectedOrigin: ch.expected_origin,
        expectedRpId: ch.expected_rp_id,
        storedPublicKeyJwk: JSON.parse(cred.public_key_jwk) as crypto.JsonWebKey,
        previousSignCount: cred.sign_count,
      });

      const now = new Date().toISOString();
      db.prepare("UPDATE admin_webauthn_credentials SET sign_count = ?, last_used_at = ? WHERE id = ?").run(newSignCount, now, cred.id);
      logAuditEvent(db, {
        actorId: actor.id,
        actorRole: actor.role,
        sessionId: actor.sessionId,
        action: "ADMIN_WEBAUTHN_VERIFIED",
        resourceType: "admin_webauthn_credentials",
        resourceId: cred.id,
        outcome: "SUCCESS",
        ipHash,
        after: { signCount: newSignCount },
      });
      return { verified: true, credentialId: input.credentialId, signCount: newSignCount, totpPreserved: true };
    });
  } catch (err) {
    if (err instanceof WebAuthnError) {
      logAuditEvent(db, {
        actorId: actor.id,
        actorRole: actor.role,
        sessionId: actor.sessionId,
        action: "ADMIN_WEBAUTHN_FAILED",
        resourceType: "webauthn",
        outcome: "DENIED",
        ipHash,
        after: { phase: "AUTHENTICATE", code: err.code },
      });
      throw new ServiceError(403, err.code, err.message);
    }
    throw err;
  }
}

export function revokeAdminWebAuthnCredential(
  actor: AuthenticatedActor,
  credentialRowId: string,
  justification: string,
  ipHash: string,
) {
  const db = getDb();
  const safeReason = assertSafeText(justification.trim(), "justificativa");
  if (safeReason.length < 8) {
    throw new ServiceError(400, "WEBAUTHN_REVOKE_JUSTIFICATION_SHORT", "Justificativa deve ter ao menos 8 caracteres.");
  }
  return runInTransaction(db, () => {
    const row = db
      .prepare("SELECT id, credential_id, revoked_at FROM admin_webauthn_credentials WHERE id = ? AND user_id = ?")
      .get(credentialRowId, actor.id) as { id: string; credential_id: string; revoked_at: string | null } | undefined;
    if (!row) throw new ServiceError(404, "WEBAUTHN_CREDENTIAL_NOT_FOUND", "Credencial WebAuthn não encontrada.");
    if (row.revoked_at !== null) throw new ServiceError(409, "WEBAUTHN_ALREADY_REVOKED", "Credencial já revogada.");

    const revokedAt = new Date().toISOString();
    db.prepare("UPDATE admin_webauthn_credentials SET revoked_at = ? WHERE id = ? AND user_id = ?").run(
      revokedAt,
      row.id,
      actor.id,
    );
    logAuditEvent(db, {
      actorId: actor.id,
      actorRole: actor.role,
      sessionId: actor.sessionId,
      action: "ADMIN_WEBAUTHN_REVOKED",
      resourceType: "admin_webauthn_credentials",
      resourceId: row.id,
      outcome: "SUCCESS",
      ipHash,
      after: { revokedAt, justification: safeReason, totpPreserved: true },
    });
    return { id: row.id, credentialId: row.credential_id, revokedAt, totpPreserved: true };
  });
}
