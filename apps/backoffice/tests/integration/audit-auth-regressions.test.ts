import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD } from "@/db/seed";
import { signAccessToken, verifyAccessToken } from "@/lib/security/jwt";
import { generateTotpCode } from "@/lib/security/totp";
import * as adminDashboardRoute from "@/app/api/v1/admin/dashboard/route";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as mfaVerifyRoute from "@/app/api/v1/auth/mfa/verify/route";
import * as refreshRoute from "@/app/api/v1/auth/refresh/route";
import * as pamMfaEnableRoute from "@/app/api/v1/pam/mfa/enable/route";
import * as pamMfaSetupRoute from "@/app/api/v1/pam/mfa/setup/route";

import { loginScoped, makeScopedReq, type ScopedSessionJar } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const makeReq = makeScopedReq;
const loginAs = (email: string, password = LAB_DEFAULT_PASSWORD): Promise<ScopedSessionJar> =>
  loginScoped(email, { password });

describe("Regressões de Auditoria — Autenticação, MFA, Sessão e JWT", () => {
  let dbFile = "";

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-audit-auth-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
    getDb();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("AUD-002 & AUD-003: rate limit MFA, challenge de uso único e bloqueio de setup MFA já ativo", async () => {
    const playerJar = await loginAs("player.alpha@lab.igaming.test");
    const setupRes = await pamMfaSetupRoute.POST(makeReq("/api/v1/pam/mfa/setup", { method: "POST", jar: playerJar }));
    expect(setupRes.status).toBe(200);
    const { secret } = (await setupRes.json()) as { secret: string };

    const code = generateTotpCode(secret);
    const enableRes = await pamMfaEnableRoute.POST(
      makeReq("/api/v1/pam/mfa/enable", { method: "POST", jar: playerJar, body: { code } }),
    );
    expect(enableRes.status).toBe(200);

    const overwriteAttempt = await pamMfaSetupRoute.POST(
      makeReq("/api/v1/pam/mfa/setup", { method: "POST", jar: playerJar }),
    );
    expect(overwriteAttempt.status).toBe(409);

    const loginStep1 = await loginRoute.POST(
      makeReq("/api/v1/auth/login", {
        method: "POST",
        scope: "PLAYER",
        body: { email: "player.alpha@lab.igaming.test", password: LAB_DEFAULT_PASSWORD },
      }),
    );
    const step1Body = (await loginStep1.json()) as { mfaRequired: boolean; mfaChallengeToken: string };
    expect(step1Body.mfaRequired).toBe(true);

    for (let i = 0; i < 4; i++) {
      const bad = await mfaVerifyRoute.POST(
        makeReq("/api/v1/auth/mfa/verify", {
          method: "POST",
          scope: "PLAYER",
          body: { mfaChallengeToken: step1Body.mfaChallengeToken, totpCode: "000000" },
        }),
      );
      expect(bad.status).toBe(401);
    }
    const locked = await mfaVerifyRoute.POST(
      makeReq("/api/v1/auth/mfa/verify", {
        method: "POST",
        scope: "PLAYER",
        body: { mfaChallengeToken: step1Body.mfaChallengeToken, totpCode: "000000" },
      }),
    );
    expect(locked.status).toBe(429);
    const db = getDb();
    expect(db.prepare("SELECT alert_type FROM security_alerts WHERE alert_type = 'MFA_BRUTE_FORCE_DETECTED'").get()).toBeTruthy();

    db.prepare("DELETE FROM rate_limit_buckets").run();
    const futureCode = generateTotpCode(secret, Date.now() + 60_000);
    db.prepare("UPDATE users SET mfa_last_step = NULL WHERE id = 'usr_player_alpha'").run();
    const validCode = generateTotpCode(secret);
    const okVerify = await mfaVerifyRoute.POST(
      makeReq("/api/v1/auth/mfa/verify", {
        method: "POST",
        scope: "PLAYER",
        body: { mfaChallengeToken: step1Body.mfaChallengeToken, totpCode: validCode },
      }),
    );
    expect(okVerify.status).toBe(200);

    const replayChallenge = await mfaVerifyRoute.POST(
      makeReq("/api/v1/auth/mfa/verify", {
        method: "POST",
        scope: "PLAYER",
        body: { mfaChallengeToken: step1Body.mfaChallengeToken, totpCode: futureCode },
      }),
    );
    expect(replayChallenge.status).toBe(401);
    expect(((await replayChallenge.json()) as { error: { code: string } }).error.code).toBe("MFA_CHALLENGE_ALREADY_USED");
  });

  it("AUD-004: aplica MFA admin fail-closed, idle_expires_at no refresh e Same-Origin no refresh", async () => {
    const admin1 = await loginAs("admin.one@lab.igaming.test");
    const db = getDb();

    db.prepare("UPDATE sessions SET mfa_verified = 0 WHERE id = ?").run(admin1.sessionId);
    const blockedAdmin = await adminDashboardRoute.GET(makeReq("/api/v1/admin/dashboard", { jar: admin1 }));
    expect(blockedAdmin.status).toBe(403);
    expect(((await blockedAdmin.json()) as { error: { code: string } }).error.code).toBe("ADMIN_MFA_REQUIRED");

    const admin2 = await loginAs("admin.two@lab.igaming.test");
    const badOriginRefresh = await refreshRoute.POST(
      makeReq("/api/v1/auth/refresh", {
        method: "POST",
        jar: admin2,
        headers: { origin: "https://attacker.example" },
      }),
    );
    expect(badOriginRefresh.status).toBe(403);

    const playerJar = await loginAs("player.alpha@lab.igaming.test");
    db.prepare("UPDATE sessions SET idle_expires_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(playerJar.sessionId);
    const idleExpiredRefresh = await refreshRoute.POST(
      makeReq("/api/v1/auth/refresh", { method: "POST", jar: playerJar }),
    );
    expect(idleExpiredRefresh.status).toBe(401);
  });

  it("AUD-005: bloqueia brute force mesmo com spoofing de X-Forwarded-For e bloqueia Referer hostil em CSRF", async () => {
    for (let i = 0; i < 4; i++) {
      const r = await loginRoute.POST(
        makeReq("/api/v1/auth/login", {
          method: "POST",
          scope: "PLAYER",
          headers: { "x-forwarded-for": `198.51.100.${10 + i}` },
          body: { email: "player.beta@lab.igaming.test", password: "WrongPassword#123" },
        }),
      );
      expect(r.status).toBe(401);
    }
    const fifthSpoofedIp = await loginRoute.POST(
      makeReq("/api/v1/auth/login", {
        method: "POST",
        scope: "PLAYER",
        headers: { "x-forwarded-for": "198.51.100.99" },
        body: { email: "player.beta@lab.igaming.test", password: "WrongPassword#123" },
      }),
    );
    expect(fifthSpoofedIp.status).toBe(429);

    const adminJar = await loginAs("admin.one@lab.igaming.test");
    const badReferer = await refreshRoute.POST(
      makeReq("/api/v1/auth/refresh", {
        method: "POST",
        jar: adminJar,
        headers: { referer: "https://evil.example/phish" },
      }),
    );
    expect(badReferer.status).toBe(403);
  });

  it("AUD-010: falha fechado em NODE_ENV=production sem IGC_JWT_SECRET e funciona com segredo CSPRNG em test", () => {
    const token = signAccessToken({ sub: "u1", sid: "s1", jti: "j1", role: "PLAYER" }, 60);
    expect(verifyAccessToken(token)?.sub).toBe("u1");

    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.IGC_JWT_SECRET;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.IGC_JWT_SECRET;
      expect(() => signAccessToken({ sub: "u1", sid: "s1", jti: "j1", role: "PLAYER" }, 60)).toThrow(
        /IGC_JWT_SECRET_REQUIRED_IN_PRODUCTION/,
      );
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      if (prevSecret !== undefined) process.env.IGC_JWT_SECRET = prevSecret;
    }
  });
});
