import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "@/db";
import { seedDatabase } from "@/db/seed";
import * as loginRoute from "@/app/api/v1/auth/login/route";
import * as usersRoute from "@/app/api/v1/admin/users/route";
import * as pamProfileRoute from "@/app/api/v1/pam/profile/route";
import { proxy } from "@/proxy";
import { loginScoped, makeScopedReq } from "../helpers/session-06c";

process.env.IGC_ARGON2_MEMORY = "4096";
process.env.IGC_ARGON2_PASSES = "1";

const SECRET = crypto.randomBytes(32).toString("hex");
const VALID_FP = "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99";
const PROXY_HEADERS = {
  "x-corezero-admin-proxy-auth": SECRET,
  "x-corezero-mtls-subject": "ops-admin-local",
  "x-corezero-mtls-fingerprint": VALID_FP,
};

describe("INFRA-PRIVATE-01 — Perímetro Privado Administrativo mTLS", () => {
  const dbPath = path.join("/tmp", `cz-private-perimeter-${Date.now()}.db`);
  const prevReq = process.env.IGC_REQUIRE_PRIVATE_ADMIN_PROXY;
  const prevSec = process.env.IGC_ADMIN_PROXY_SHARED_SECRET;

  beforeAll(() => {
    process.env.IGC_DB_PATH = dbPath;
    delete process.env.IGC_REQUIRE_PRIVATE_ADMIN_PROXY;
    delete process.env.IGC_ADMIN_PROXY_SHARED_SECRET;
    resetDbForTests();
    seedDatabase(getDb());
  });

  afterAll(() => {
    if (prevReq === undefined) delete process.env.IGC_REQUIRE_PRIVATE_ADMIN_PROXY;
    else process.env.IGC_REQUIRE_PRIVATE_ADMIN_PROXY = prevReq;
    if (prevSec === undefined) delete process.env.IGC_ADMIN_PROXY_SHARED_SECRET;
    else process.env.IGC_ADMIN_PROXY_SHARED_SECRET = prevSec;
    resetDbForTests();
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
  });

  it("bloqueia acesso direto, header forjado e preserva login mTLS + Player BFF", async () => {
    // Cria sessão admin e player antes de ativar enforcement estrito nos mocks sem proxy headers
    const adminJar = await loginScoped("admin.one@lab.igaming.test");
    const playerJar = await loginScoped("player.alpha@lab.igaming.test");

    process.env.IGC_REQUIRE_PRIVATE_ADMIN_PROXY = "true";
    process.env.IGC_ADMIN_PROXY_SHARED_SECRET = SECRET;

    // 1. Proxy HTML (/login e /backoffice) sem proxy headers é bloqueado com 403
    const htmlDirect = proxy(new NextRequest("http://127.0.0.1:14423/login"));
    expect(htmlDirect.status).toBe(403);
    expect(htmlDirect.headers.get("content-security-policy")).toContain("default-src 'self'");

    const htmlSpoofed = proxy(
      new NextRequest("http://127.0.0.1:14423/backoffice", {
        headers: {
          "x-corezero-admin-proxy-auth": "segredo-invalido-spoofado-para-teste-000",
          "x-corezero-mtls-subject": "ops-admin-local",
          "x-corezero-mtls-fingerprint": VALID_FP,
        },
      }),
    );
    expect(htmlSpoofed.status).toBe(403);

    // 2. HTML via proxy autenticado passa para redirecionamento/fluxo normal
    const htmlViaProxy = proxy(new NextRequest("http://127.0.0.1:4423/login", { headers: PROXY_HEADERS }));
    expect(htmlViaProxy.status).toBe(200);

    // 3. APIs auth/admin sem proxy headers falham 403 mesmo com sessão/credencial válida
    const apiLoginDirect = await loginRoute.POST(
      makeScopedReq("/api/v1/auth/login", {
        method: "POST",
        scope: "ADMIN",
        body: { email: "admin.one@lab.igaming.test", password: "Lab-Test-Only-Password#99" },
      }),
    );
    expect(apiLoginDirect.status).toBe(403);

    const apiUsersDirect = await usersRoute.GET(makeScopedReq("/api/v1/admin/users", { jar: adminJar }));
    expect(apiUsersDirect.status).toBe(403);

    // 4. API admin via proxy mTLS retorna 200 preservando RBAC
    const apiUsersProxy = await usersRoute.GET(
      makeScopedReq("/api/v1/admin/users", { jar: adminJar, headers: PROXY_HEADERS }),
    );
    expect(apiUsersProxy.status).toBe(200);

    // 5. Player BFF interno continua autorizado no mesmo backend PAM sem mTLS de usuário final
    const playerProfile = await pamProfileRoute.GET(
      makeScopedReq("/api/v1/pam/profile", { jar: playerJar, scope: "PLAYER" }),
    );
    expect(playerProfile.status).toBe(200);
  });
});
