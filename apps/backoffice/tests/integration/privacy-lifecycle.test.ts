import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import { verifyAuditChain } from "@/lib/security/audit";
import * as closeRoute from "@/app/api/v1/pam/close-account/route";
import * as exportRoute from "@/app/api/v1/pam/privacy/export/route";
import * as anonymizeRoute from "@/app/api/v1/admin/privacy/anonymize/route";
import * as retentionRoute from "@/app/api/v1/admin/privacy/retention-preview/route";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

describe("RR-07 — exportação LGPD, anonimização controlada e prévia de retenção", () => {
  let dbFile = "";

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-privacy-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
  });

  afterEach(() => {
    resetDbForTests();
    for (const s of ["", "-wal", "-shm"]) fs.rmSync(dbFile + s, { force: true });
  });

  it("exporta dados do titular sem segredos, bloqueia BOLA e exige CLOSED + papel COMPLIANCE para anonimizar", async () => {
    const playerJar = await loginScoped("player.alpha@lab.igaming.test", { scope: "PLAYER" });
    const betaJar = await loginScoped("player.beta@lab.igaming.test", { scope: "PLAYER" });
    const supportJar = await loginScoped("support@lab.igaming.test", { scope: "ADMIN" });
    const complianceJar = await loginScoped("compliance@lab.igaming.test", { scope: "ADMIN" });

    // 1. Exportação do próprio titular sem expor credenciais/segredos + anti-BOLA
    const exportOk = await exportRoute.GET(makeScopedReq("/api/v1/pam/privacy/export", { method: "GET", jar: playerJar }));
    expect(exportOk.status).toBe(200);
    const expText = await exportOk.text();
    expect(expText).not.toContain("password_hash");
    expect(expText).not.toContain("mfa_secret_enc");
    expect(expText).not.toContain("csrf_token");
    expect(expText).not.toContain("refresh_token_hash");
    const bolaBlocked = await exportRoute.GET(
      makeScopedReq(`/api/v1/pam/privacy/export?userId=${playerJar.userId}`, { method: "GET", jar: betaJar }),
    );
    expect(bolaBlocked.status).toBe(403);

    // 2. Anonimização rejeita SUPPORT (403) e conta ACTIVE (409)
    const supDenied = await anonymizeRoute.POST(
      makeScopedReq("/api/v1/admin/privacy/anonymize", {
        method: "POST",
        jar: supportJar,
        body: { targetUserId: playerJar.userId, justification: "Solicitação de exclusão LGPD sintética." },
      }),
    );
    expect(supDenied.status).toBe(403);

    const activeRejected = await anonymizeRoute.POST(
      makeScopedReq("/api/v1/admin/privacy/anonymize", {
        method: "POST",
        jar: complianceJar,
        body: { targetUserId: playerJar.userId, justification: "Solicitação de exclusão LGPD sintética." },
      }),
    );
    expect(activeRejected.status).toBe(409);

    // 3. Encerramento pelo titular -> status CLOSED -> anonimização pelo COMPLIANCE preserva ledger/rounds/audit
    const closeRes = await closeRoute.POST(
      makeScopedReq("/api/v1/pam/close-account", {
        method: "POST",
        jar: playerJar,
        body: { currentPassword: LAB_DEFAULT_PASSWORD, reason: "Encerramento sintético para teste LGPD" },
      }),
    );
    expect(closeRes.status).toBe(200);

    const db = getDb();
    const roundsBefore = (db.prepare("SELECT COUNT(*) c FROM game_rounds WHERE user_id = ?").get(playerJar.userId) as { c: number }).c;
    const ledgerBefore = (db.prepare("SELECT COUNT(*) c FROM ledger_entries WHERE user_id = ?").get(playerJar.userId) as { c: number }).c;

    const anonOk = await anonymizeRoute.POST(
      makeScopedReq("/api/v1/admin/privacy/anonymize", {
        method: "POST",
        jar: complianceJar,
        body: { targetUserId: playerJar.userId, justification: "Cumprimento de solicitação LGPD pós-encerramento" },
      }),
    );
    expect(anonOk.status).toBe(200);

    const userRow = db.prepare("SELECT email, display_name, status, declared_birth_year FROM users WHERE id = ?").get(playerJar.userId) as {
      email: string;
      display_name: string;
      status: string;
      declared_birth_year: number;
    };
    expect(userRow.email).toContain("@erased.igaming.test");
    expect(userRow.display_name).toBe("Titular Anonimizado");
    expect(userRow.declared_birth_year).toBe(0);
    expect((db.prepare("SELECT COUNT(*) c FROM game_rounds WHERE user_id = ?").get(playerJar.userId) as { c: number }).c).toBe(roundsBefore);
    expect((db.prepare("SELECT COUNT(*) c FROM ledger_entries WHERE user_id = ?").get(playerJar.userId) as { c: number }).c).toBe(ledgerBefore);
    expect(verifyAuditChain(db).valid).toBe(true);

    // 4. Retention preview é estritamente dry-run (não apaga nada)
    const auditBefore = (db.prepare("SELECT COUNT(*) c FROM audit_logs").get() as { c: number }).c;
    const prevRes = await retentionRoute.GET(
      makeScopedReq("/api/v1/admin/privacy/retention-preview?referenceDate=2035-01-01T00:00:00.000Z", {
        method: "GET",
        jar: complianceJar,
      }),
    );
    expect(prevRes.status).toBe(200);
    const prevJson = await prevRes.json();
    expect(prevJson.dryRun).toBe(true);
    expect(prevJson.automaticDeletionEnabled).toBe(false);
    expect((db.prepare("SELECT COUNT(*) c FROM audit_logs").get() as { c: number }).c).toBe(auditBefore);
  });
});
