import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import * as authOptsRoute from "@/app/api/v1/admin/webauthn/authenticate/options/route";
import * as authVerifyRoute from "@/app/api/v1/admin/webauthn/authenticate/verify/route";
import * as credListRoute from "@/app/api/v1/admin/webauthn/credentials/route";
import * as regOptsRoute from "@/app/api/v1/admin/webauthn/register/options/route";
import * as regVerifyRoute from "@/app/api/v1/admin/webauthn/register/verify/route";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

function cborHeader(major: number, len: number): Buffer {
  if (len < 24) return Buffer.from([(major << 5) | len]);
  if (len < 256) return Buffer.from([(major << 5) | 24, len]);
  return Buffer.from([(major << 5) | 25, len >> 8, len & 0xff]);
}
const cborBytes = (b: Buffer) => Buffer.concat([cborHeader(2, b.length), b]);
const cborText = (s: string) => Buffer.concat([cborHeader(3, Buffer.byteLength(s)), Buffer.from(s, "utf8")]);
const cborInt = (n: number) => (n >= 0 ? cborHeader(0, n) : cborHeader(1, -1 - n));

function buildSyntheticPasskey() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" }) as { x: string; y: string };
  const xBuf = Buffer.from(jwk.x, "base64url");
  const yBuf = Buffer.from(jwk.y, "base64url");
  const coseKey = Buffer.concat([
    cborHeader(5, 5),
    cborInt(1), cborInt(2),
    cborInt(3), cborInt(-7),
    cborInt(-1), cborInt(1),
    cborInt(-2), cborBytes(xBuf),
    cborInt(-3), cborBytes(yBuf),
  ]);
  const credId = crypto.randomBytes(16);
  const rpHash = crypto.createHash("sha256").update("admin.localhost").digest();
  const makeAuthData = (flags: number, count: number, extra = Buffer.alloc(0)) => {
    const out = Buffer.alloc(37);
    rpHash.copy(out, 0);
    out[32] = flags;
    out.writeUInt32BE(count, 33);
    return Buffer.concat([out, extra]);
  };
  const credHeader = Buffer.alloc(18);
  credHeader.writeUInt16BE(credId.length, 16);
  const regAuthData = makeAuthData(0x45, 1, Buffer.concat([credHeader, credId, coseKey]));
  const attestationObject = Buffer.concat([
    cborHeader(5, 3),
    cborText("fmt"), cborText("none"),
    cborText("attStmt"), cborHeader(5, 0),
    cborText("authData"), cborBytes(regAuthData),
  ]).toString("base64url");

  return {
    credentialId: credId.toString("base64url"),
    attestationObject,
    signAssertion(challenge: string, origin: string, rpId: string, signCount: number) {
      const rp = crypto.createHash("sha256").update(rpId).digest();
      const ad = Buffer.alloc(37);
      rp.copy(ad, 0);
      ad[32] = 0x05; // UP + UV
      ad.writeUInt32BE(signCount, 33);
      const clientData = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin }));
      const clientHash = crypto.createHash("sha256").update(clientData).digest();
      const sig = crypto.sign("sha256", Buffer.concat([ad, clientHash]), privateKey);
      return {
        credentialId: credId.toString("base64url"),
        clientDataJSON: clientData.toString("base64url"),
        authenticatorData: ad.toString("base64url"),
        signature: sig.toString("base64url"),
      };
    },
  };
}

describe("RR-04 — PoC WebAuthn Admin (registro, asserção P-256, anti-replay, anti-clone, RBAC)", () => {
  let dbFile = "";

  beforeEach(() => {
    dbFile = path.join("/tmp", `igc-webauthn-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
    resetDbForTests(dbFile);
  });

  afterEach(() => {
    resetDbForTests();
    for (const s of ["", "-wal", "-shm"]) fs.rmSync(dbFile + s, { force: true });
  });

  it("registra passkey admin P-256, autentica, bloqueia replay/clone/origin e isola PLAYER", async () => {
    const adminJar = await loginScoped("admin.one@lab.igaming.test", { scope: "ADMIN" });
    const playerJar = await loginScoped("player.alpha@lab.igaming.test", { scope: "PLAYER" });
    const origin = "http://admin.localhost:3310";
    const key = buildSyntheticPasskey();

    // 1. PLAYER bloqueado no endpoint WebAuthn admin
    const playerBlocked = await regOptsRoute.POST(makeScopedReq("/api/v1/admin/webauthn/register/options", { method: "POST", jar: playerJar }));
    expect(playerBlocked.status).toBe(403);

    // 2. IP literal rejeitado conforme W3C WebAuthn (exige domínio)
    const ipReq = await regOptsRoute.POST(
      makeScopedReq("/api/v1/admin/webauthn/register/options", {
        method: "POST",
        jar: adminJar,
        headers: { host: "127.0.0.1:3310", origin: "http://127.0.0.1:3310" },
      }),
    );
    expect(ipReq.status).toBe(400);

    // 3. Sem CSRF bloqueado
    const noCsrf = await regOptsRoute.POST(makeScopedReq("/api/v1/admin/webauthn/register/options", { method: "POST", jar: adminJar, omitCsrfHeader: true }));
    expect(noCsrf.status).toBe(403);

    // 4. Registro completo P-256
    const regOptsRes = await regOptsRoute.POST(makeScopedReq("/api/v1/admin/webauthn/register/options", { method: "POST", jar: adminJar }));
    expect(regOptsRes.status).toBe(200);
    const regOpts = (await regOptsRes.json()).options;
    const regClientData = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge: regOpts.challenge, origin })).toString("base64url");
    const regVerifyRes = await regVerifyRoute.POST(
      makeScopedReq("/api/v1/admin/webauthn/register/verify", {
        method: "POST",
        jar: adminJar,
        body: { clientDataJSON: regClientData, attestationObject: key.attestationObject, label: "YubiKey Lab", transports: ["internal"] },
      }),
    );
    expect(regVerifyRes.status).toBe(201);

    // 5. Autenticação válida (signCount 1 -> 2)
    const authOptsRes = await authOptsRoute.POST(makeScopedReq("/api/v1/admin/webauthn/authenticate/options", { method: "POST", jar: adminJar }));
    expect(authOptsRes.status).toBe(200);
    const { challenge } = (await authOptsRes.json()).options;
    const assertion2 = key.signAssertion(challenge, origin, "admin.localhost", 2);
    const authOk = await authVerifyRoute.POST(
      makeScopedReq("/api/v1/admin/webauthn/authenticate/verify", { method: "POST", jar: adminJar, body: assertion2 }),
    );
    expect(authOk.status).toBe(200);
    const authJson = await authOk.json();
    expect(authJson).toMatchObject({ verified: true, signCount: 2, totpPreserved: true });

    // 6. Replay do mesmo challenge falha (401)
    const replay = await authVerifyRoute.POST(
      makeScopedReq("/api/v1/admin/webauthn/authenticate/verify", { method: "POST", jar: adminJar, body: assertion2 }),
    );
    expect(replay.status).toBe(401);

    // 7. Falha por origin incorreto consome o challenge (não permite reutilização em seguida)
    const optsBadOrig = (await (await authOptsRoute.POST(makeScopedReq("/api/v1/admin/webauthn/authenticate/options", { method: "POST", jar: adminJar }))).json()).options;
    const badOrig = await authVerifyRoute.POST(
      makeScopedReq("/api/v1/admin/webauthn/authenticate/verify", {
        method: "POST",
        jar: adminJar,
        body: key.signAssertion(optsBadOrig.challenge, "https://evil.example", "admin.localhost", 3),
      }),
    );
    expect(badOrig.status).toBe(403);
    const reuseAfterFail = await authVerifyRoute.POST(
      makeScopedReq("/api/v1/admin/webauthn/authenticate/verify", {
        method: "POST",
        jar: adminJar,
        body: key.signAssertion(optsBadOrig.challenge, origin, "admin.localhost", 3),
      }),
    );
    expect(reuseAfterFail.status).toBe(401);

    // 8. Contador regressivo (possível clonagem signCount=1 <= stored 2) bloqueado (403)
    const optsClone = (await (await authOptsRoute.POST(makeScopedReq("/api/v1/admin/webauthn/authenticate/options", { method: "POST", jar: adminJar }))).json()).options;
    const cloneAttempt = await authVerifyRoute.POST(
      makeScopedReq("/api/v1/admin/webauthn/authenticate/verify", {
        method: "POST",
        jar: adminJar,
        body: key.signAssertion(optsClone.challenge, origin, "admin.localhost", 1),
      }),
    );
    expect(cloneAttempt.status).toBe(403);

    // 9. Listagem preserva TOTP ativo e não expõe chave privada
    const listRes = await credListRoute.GET(makeScopedReq("/api/v1/admin/webauthn/credentials", { method: "GET", jar: adminJar }));
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.totpPreserved).toBe(true);
    expect(listBody.credentials).toHaveLength(1);
    expect(JSON.stringify(listBody)).not.toContain("\"d\"");
  });
});
