import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { LAB_DEFAULT_PASSWORD, seedDatabase } from "@/db/seed";
import * as resetConfirmRoute from "@/app/api/v1/auth/password-reset/confirm/route";
import * as resetRequestRoute from "@/app/api/v1/auth/password-reset/request/route";
import { sha256Hex } from "@/lib/security/jwt";
import { resolveLocalSmtpConfig } from "@/lib/services/auth/smtp-client";
import { revokePendingPasswordResetTokens } from "@/lib/services/auth/password-reset-service";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

function startEphemeralSmtp() {
  const received: Array<{ from: string; to: string[]; body: string }> = [];
  const server = net.createServer((sock) => {
    sock.on("error", () => {});
    let buf = "";
    let inData = false;
    let from = "";
    let to: string[] = [];
    let lines: string[] = [];
    sock.write("220 localhost Test SMTP\r\n");
    sock.on("data", (c) => {
      buf += c.toString("utf8");
      let idx: number;
      while ((idx = buf.indexOf("\r\n")) !== -1) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        if (inData) {
          if (line === ".") {
            inData = false;
            received.push({ from, to, body: lines.join("\n") });
            from = "";
            to = [];
            lines = [];
            sock.write("250 Ok\r\n");
          } else lines.push(line);
          continue;
        }
        const up = line.toUpperCase();
        if (up.startsWith("EHLO")) sock.write("250 localhost\r\n");
        else if (up.startsWith("MAIL FROM:")) { from = line; sock.write("250 Ok\r\n"); }
        else if (up.startsWith("RCPT TO:")) { to.push(line); sock.write("250 Ok\r\n"); }
        else if (up === "DATA") { inData = true; sock.write("354 Go\r\n"); }
        else if (up === "QUIT") { sock.write("221 Bye\r\n"); sock.end(); }
        else sock.write("502 Unknown\r\n");
      }
    });
  });
  return new Promise<{ port: number; received: typeof received; close: () => Promise<void> }>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as net.AddressInfo;
      resolve({
        port: addr.port,
        received,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

describe("Password Recovery — SMTP Local (Mailpit-compatível)", () => {
  let dbFile = "";
  let smtp: Awaited<ReturnType<typeof startEphemeralSmtp>>;

  beforeAll(async () => {
    dbFile = path.join("/tmp", `igc-pwreset-smtp-${Date.now()}.db`);
    resetDbForTests(dbFile);
    seedDatabase(getDb());
    smtp = await startEphemeralSmtp();
    process.env.IGC_SMTP_HOST = "127.0.0.1";
    process.env.IGC_SMTP_PORT = String(smtp.port);
    process.env.PLAYER_FRONTEND_BASE_URL = "http://127.0.0.1:4222";
  });

  afterAll(async () => {
    delete process.env.IGC_SMTP_HOST;
    delete process.env.IGC_SMTP_PORT;
    delete process.env.PLAYER_FRONTEND_BASE_URL;
    await smtp.close();
    resetDbForTests();
    fs.rmSync(dbFile, { force: true });
  });

  it("bloqueia qualquer servidor SMTP fora de loopback", () => {
    expect(() =>
      resolveLocalSmtpConfig({ ...process.env, IGC_SMTP_HOST: "smtp.externo.example", IGC_SMTP_PORT: "25" }),
    ).toThrow(
      "SMTP_NON_LOOPBACK_FORBIDDEN",
    );
  });

  it("envia link via SMTP local, revoga tokens anteriores, confirma nova senha, invalida sessões e impede replay", async () => {
    const db = getDb();
    const jar = await loginScoped("player.alpha@lab.igaming.test");
    const activeBefore = db
      .prepare("SELECT COUNT(*) n FROM sessions WHERE user_id = ? AND revoked_at IS NULL")
      .get(jar.userId) as { n: number };
    expect(activeBefore.n).toBeGreaterThanOrEqual(1);

    // 1ª solicitação
    const r1 = await resetRequestRoute.POST(
      makeScopedReq("/api/v1/auth/password-reset/request", {
        method: "POST",
        scope: "PLAYER",
        headers: { "x-forwarded-for": "10.0.1.1" },
        body: { email: "player.alpha@lab.igaming.test" },
      }),
    );
    expect(r1.status).toBe(200);
    expect(smtp.received.length).toBe(1);
    const tok1 = /token=([a-f0-9]+)/.exec(smtp.received[0].body)?.[1] ?? "";
    expect(tok1.length).toBe(64);

    // 2ª solicitação deve revogar o token anterior
    const r2 = await resetRequestRoute.POST(
      makeScopedReq("/api/v1/auth/password-reset/request", {
        method: "POST",
        scope: "PLAYER",
        headers: { "x-forwarded-for": "10.0.1.2" },
        body: { email: "player.alpha@lab.igaming.test" },
      }),
    );
    expect(r2.status).toBe(200);
    expect(smtp.received.length).toBe(2);
    const tok2 = /token=([a-f0-9]+)/.exec(smtp.received[1].body)?.[1] ?? "";
    expect(tok2).not.toBe(tok1);

    // Token nunca gravado em claro no banco
    const outbox = db
      .prepare("SELECT token_preview_ref FROM simulated_email_outbox WHERE user_id = ? ORDER BY created_at DESC LIMIT 1")
      .get(jar.userId) as { token_preview_ref: string };
    expect(outbox.token_preview_ref).toBe(`redacted:${sha256Hex(tok2).slice(0, 12)}`);

    // Replay do 1º token (revogado) é recusado
    const cOld = await resetConfirmRoute.POST(
      makeScopedReq("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        scope: "PLAYER",
        body: { token: tok1, newPassword: `${LAB_DEFAULT_PASSWORD}!9` },
      }),
    );
    expect(cOld.status).toBe(400);

    // Política de senha fraca recusada
    const cWeak = await resetConfirmRoute.POST(
      makeScopedReq("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        scope: "PLAYER",
        body: { token: tok2, newPassword: "password123" },
      }),
    );
    expect(cWeak.status).toBe(400);

    // Confirmação válida com o 2º token + invalidação das sessões existentes
    const nextPass = "Esmeralda#Homolog987!";
    const cOk = await resetConfirmRoute.POST(
      makeScopedReq("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        scope: "PLAYER",
        body: { token: tok2, newPassword: nextPass },
      }),
    );
    expect(cOk.status).toBe(200);

    const activeAfter = db
      .prepare("SELECT COUNT(*) n FROM sessions WHERE user_id = ? AND revoked_at IS NULL")
      .get(jar.userId) as { n: number };
    expect(activeAfter.n).toBe(0);

    // Reutilização do 2º token recusada (uso único)
    const cReplay = await resetConfirmRoute.POST(
      makeScopedReq("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        scope: "PLAYER",
        body: { token: tok2, newPassword: `${nextPass}2` },
      }),
    );
    expect(cReplay.status).toBe(400);

    // Anti-enumeração: conta inexistente e SMTP fora do ar mantêm resposta neutra 200
    const rUnknown = await resetRequestRoute.POST(
      makeScopedReq("/api/v1/auth/password-reset/request", {
        method: "POST",
        scope: "PLAYER",
        headers: { "x-forwarded-for": "10.0.1.3" },
        body: { email: "naoexiste@lab.igaming.test" },
      }),
    );
    expect(rUnknown.status).toBe(200);

    // Revogação manual explícita + expiração
    const r3 = await resetRequestRoute.POST(
      makeScopedReq("/api/v1/auth/password-reset/request", {
        method: "POST",
        scope: "PLAYER",
        headers: { "x-forwarded-for": "10.0.1.4" },
        body: { email: "player.alpha@lab.igaming.test" },
      }),
    );
    expect(r3.status).toBe(200);
    const revoked = revokePendingPasswordResetTokens(jar.userId, "usr_admin_01", "ip-admin");
    expect(revoked).toBe(1);

    // SMTP indisponível: audita falha sem vazar token e mantém resposta neutra 200
    process.env.IGC_SMTP_PORT = "1";
    const rDown = await resetRequestRoute.POST(
      makeScopedReq("/api/v1/auth/password-reset/request", {
        method: "POST",
        scope: "PLAYER",
        headers: { "x-forwarded-for": "10.0.1.5" },
        body: { email: "player.alpha@lab.igaming.test" },
      }),
    );
    expect(rDown.status).toBe(200);
    const failAudit = db
      .prepare("SELECT COUNT(*) n FROM audit_logs WHERE action = 'PASSWORD_RESET_DELIVERY_FAILED'")
      .get() as { n: number };
    expect(failAudit.n).toBe(1);
  });
});
