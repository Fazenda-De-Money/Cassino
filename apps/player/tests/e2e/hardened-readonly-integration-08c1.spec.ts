import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const PLAYER_ORIGIN = process.env.PLAYER_ORIGIN || "http://player.localhost:3402";
const ADMIN_ORIGIN = process.env.ADMIN_ORIGIN || "http://admin.localhost:3410";
const LAB_PASSWORD = process.env.IGC_LAB_DEFAULT_PASSWORD || "LabZero#2026!";
const EVIDENCE_FILE = path.resolve(process.cwd(), "../../docs/integration/hardened-8180-8181-evidence.json");
const SHOT_DIR = path.resolve(process.cwd(), "../../docs/integration/screenshots/08c1-hardened");

function generateSeededTotp(userId: string): string {
  const seed = process.env.IGC_LAB_TOTP_SEED || "CORE_ZERO_LAB_TOTP_V1";
  const key = crypto.createHmac("sha256", seed).update(userId).digest().subarray(0, 20);
  const counter = BigInt(Math.floor(Date.now() / 30_000));
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(counter);
  const hmac = crypto.createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return String(code).padStart(6, "0");
}

test.describe("CORE_ZERO — Validação Complementar Somente-Leitura (:8180 Hardened + :8181)", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
  });

  test("valida :8180/:8181 read-only, proveniência explícita, zero vazamento de tokens e isolamento :3410", async ({ browser }) => {
    test.setTimeout(120_000);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    const leakedNetwork: string[] = [];
    page.on("response", async (res) => {
      const url = res.url();
      if (!url.startsWith(PLAYER_ORIGIN)) return;
      const headersTxt = JSON.stringify(res.headers());
      if (/Bearer\s+eyJ|CORE_ZERO_TOKEN_SECRET|PAM_INTERNAL_BFF_SECRET|X-API-Key/i.test(headersTxt)) {
        leakedNetwork.push(`header:${url}`);
      }
      if (res.headers()["content-type"]?.includes("application/json")) {
        const body = await res.text().catch(() => "");
        if (/CORE_ZERO_TOKEN_SECRET|FC_07A_RUNTIME_PASS|server_seed_hex|8080/i.test(body)) {
          leakedNetwork.push(`body:${url}`);
        }
      }
    });

    const healthRes = await page.request.get(`${PLAYER_ORIGIN}/api/services/health`);
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    const fcSvc = healthJson.services.find((s: { id: string }) => s.id === "financial_core_http");
    const simSvc = healthJson.services.find((s: { id: string }) => s.id === "sim_report_http");
    expect(fcSvc.endpoint).toBe("http://127.0.0.1:8180");
    expect(fcSvc.status).toBe("ONLINE");
    expect(simSvc.endpoint).toBe("http://127.0.0.1:8181");
    expect(simSvc.status).toBe("ONLINE");
    expect(JSON.stringify(healthJson)).not.toContain(":8080");

    const catalogRes = await page.request.get(`${PLAYER_ORIGIN}/api/catalog`);
    const catalogJson = await catalogRes.json();
    expect(catalogJson.engineEndpoint).toBe("http://127.0.0.1:8181");
    expect(catalogJson.models).toHaveLength(4);

    const distRes = await page.request.get(`${PLAYER_ORIGIN}/api/models/roulette_eu/distribution`);
    const distJson = await distRes.json();
    expect(distJson.studioDataSource).toBe("LIVE_READ_ONLY");

    const simListRes = await page.request.get(`${PLAYER_ORIGIN}/api/simulations`);
    const simListJson = await simListRes.json();
    expect(simListJson.studioDataSource).toBe("LIVE_READ_ONLY");
    expect(simListJson.experiments.some((e: { experiment_id: string }) => e.experiment_id === "exp-07b-local-seed")).toBe(true);

    const simExpRes = await page.request.get(`${PLAYER_ORIGIN}/api/simulations/exp-07b-local-seed`);
    const simExpJson = await simExpRes.json();
    expect(simExpJson.studioDataSource).toBe("LIVE_READ_ONLY");

    const exportCsv = await page.request.get(`${PLAYER_ORIGIN}/api/simulations/exp-07b-local-seed/export?format=csv`);
    expect(exportCsv.status()).toBe(200);
    expect(await exportCsv.text()).toContain("coinflip,v1.0.0");

    const fixturesRes = await page.request.get(`${PLAYER_ORIGIN}/api/fixtures`);
    expect(fixturesRes.headers()["x-core-zero-data-source"]).toBe("SYNTHETIC_FIXTURE");
    const fixturesJson = await fixturesRes.json();
    expect(fixturesJson.studioDataSource).toBe("SYNTHETIC_FIXTURE");
    expect(fixturesJson.fixtures).toHaveLength(15);

    const verifyRes = await page.request.post(`${PLAYER_ORIGIN}/api/verify`, {
      headers: { origin: PLAYER_ORIGIN },
      data: {
        server_seed_hex: "00".repeat(32),
        expected_server_seed_hash: "ab".repeat(32),
        client_seed: "readonly-audit",
        nonce: 1,
        model_id: "coinflip",
        model_version: "v1.0.0",
        expected_spec_digest: catalogJson.models[0].model.spec_digest,
        stake: 1000,
        expected_outcome: {
          model_id: "coinflip",
          model_version: "v1.0.0",
          spec_digest: catalogJson.models[0].model.spec_digest,
          mode: "STANDARD",
          label: "WIN_MATCH",
          value: "CARA",
          won: true,
          multiplier_num: 196,
          multiplier_den: 100,
        },
        expected_payout: 1960,
      },
    });
    expect(verifyRes.status()).toBe(200);
    expect(verifyRes.headers()["x-core-zero-data-source"]).toBe("LIVE_READ_ONLY");
    const verifyJson = await verifyRes.json();
    expect(verifyJson.studioDataSource).toBe("LIVE_READ_ONLY");
    expect(verifyJson.report.valid).toBe(false);
    expect(verifyJson.report.seed_commitment_match).toBe(false);

    await page.goto(`${PLAYER_ORIGIN}/simulation`, { waitUntil: "networkidle" });
    await expect(page.getByText("LIVE_READ_ONLY").first()).toBeVisible();
    await expect(page.getByLabel("Experimento / Escala Amostral")).toHaveValue("exp-07b-local-seed");
    await page.screenshot({ path: path.join(SHOT_DIR, "studio-8181-live.png"), fullPage: true });

    await page.goto(`${PLAYER_ORIGIN}/simulation/roulette_eu`, { waitUntil: "networkidle" });
    await page.getByTestId("emerald-presentation-stage").scrollIntoViewIfNeeded();
    await expect(page.getByText("DATA_SOURCE = SYNTHETIC_FIXTURE").first()).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "simulation-roulette-fixture.png"), fullPage: true });

    await page.goto(`${PLAYER_ORIGIN}/login`, { waitUntil: "networkidle" });
    await page.getByLabel("E-mail sintético").fill("player.alpha@lab.igaming.test");
    await page.locator('input[autocomplete="current-password"]').fill(LAB_PASSWORD);
    await page.getByRole("button", { name: /^Entrar$/i }).click();
    await page.waitForURL(`${PLAYER_ORIGIN}/wallet`);
    const walletApi = await page.request.get(`${PLAYER_ORIGIN}/api/wallet`);
    const walletJson = await walletApi.json();
    expect(walletJson.status).toBe("CONNECTED");
    expect(walletJson.actorId).toBeTruthy();
    await page.screenshot({ path: path.join(SHOT_DIR, "wallet-8180.png"), fullPage: true });

    await page.goto(`${PLAYER_ORIGIN}/history`, { waitUntil: "networkidle" });
    const historyApi = await page.request.get(`${PLAYER_ORIGIN}/api/history`);
    const historyJson = await historyApi.json();
    expect(historyJson.ledger.status).toBe("CONNECTED");
    expect(historyJson.roundsStatus).toBe("AVAILABLE");
    expect(Array.isArray(historyJson.rounds)).toBe(true);
    await page.screenshot({ path: path.join(SHOT_DIR, "history-readonly.png"), fullPage: true });

    const browserSecrets = await page.evaluate(() => ({
      localStorageKeys: Object.keys(window.localStorage),
      sessionStorageKeys: Object.keys(window.sessionStorage),
      cookieNames: document.cookie,
      hasJwtInBody: /Bearer\s+eyJ|FC_07A_RUNTIME_PASS/.test(document.body.innerText),
    }));
    expect(browserSecrets.hasJwtInBody).toBe(false);
    expect(browserSecrets.cookieNames).not.toContain("cz_player_access");
    expect(browserSecrets.cookieNames).not.toContain("cz_admin");
    expect(leakedNetwork).toEqual([]);
    await ctx.close();

    const aCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const aPage = await aCtx.newPage();
    await aPage.goto(`${ADMIN_ORIGIN}/login`, { waitUntil: "networkidle" });
    await aPage.fill("#admin-email", "admin.two@lab.igaming.test");
    await aPage.fill("#admin-password", LAB_PASSWORD);
    await aPage.click('button[type="submit"]');
    await aPage.fill("#admin-totp", generateSeededTotp("usr_admin_02"));
    await aPage.click('button[type="submit"]');
    await aPage.waitForURL(`${ADMIN_ORIGIN}/backoffice`);
    await expect(aPage.getByText("http://127.0.0.1:8180").first()).toBeVisible();
    await aPage.screenshot({ path: path.join(SHOT_DIR, "backoffice-8180-online.png"), fullPage: true });
    await aCtx.close();

    fs.writeFileSync(
      EVIDENCE_FILE,
      JSON.stringify(
        {
          capturedAt: new Date().toISOString(),
          financialCoreEndpoint: fcSvc.endpoint,
          financialCoreStatus: fcSvc.status,
          walletStatus: walletJson.status,
          walletDataOrigin: walletJson.dataOrigin,
          walletProvisioned: walletJson.walletProvisioned,
          ledgerStatus: historyJson.ledger.status,
          simReportEndpoint: simSvc.endpoint,
          simReportStatus: simSvc.status,
          catalogCount: catalogJson.models.length,
          fixturesCount: fixturesJson.fixtures.length,
          fixturesSource: fixturesJson.studioDataSource,
          verifySource: verifyJson.studioDataSource,
          historyRoundsCount: historyJson.rounds.length,
          zeroSecretLeaks: leakedNetwork.length === 0 && !browserSecrets.hasJwtInBody,
        },
        null,
        2,
      ),
    );
  });
});
