import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PLAYER_ORIGIN = process.env.PLAYER_ORIGIN || "http://player.localhost:3402";
const ADMIN_ORIGIN = process.env.ADMIN_ORIGIN || "http://admin.localhost:3410";
const LAB_PASSWORD = process.env.IGC_LAB_DEFAULT_PASSWORD || "LabZero#2026!";
const SHOT_DIR = path.resolve(process.cwd(), "../../docs/integration/screenshots/08c1");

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

function attachCspListener(page: Page, bucket: string[]) {
  page.on("console", (msg) => {
    const t = msg.text();
    if (/Content Security Policy|unsafe-eval|EvalError/i.test(t)) bucket.push(t);
  });
  page.on("pageerror", (err) => {
    if (/Content Security Policy|unsafe-eval|EvalError/i.test(err.message)) bucket.push(err.message);
  });
}

async function assertCleanAxe(page: Page, label: string) {
  const res = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const severe = res.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(severe, `${label}: violações WCAG AA`).toEqual([]);
}

async function checkMetrics(page: Page, expectAvif: boolean) {
  return page.evaluate((needAvif) => {
    const doc = document.documentElement;
    const imgs = Array.from(document.querySelectorAll("img")).filter((img) => img.complete && img.naturalWidth > 0);
    const avifs = imgs.filter((img) => img.currentSrc.includes("/art/emerald/opt/") && img.currentSrc.endsWith(".avif"));
    const primaryControls = Array.from(
      document.querySelectorAll('main a, main button, input:not([type="hidden"]), button[type="submit"], .cz-touch-control'),
    );
    const minControlH = primaryControls.length
      ? Math.min(...primaryControls.map((el) => Math.round(el.getBoundingClientRect().height)).filter((n) => n > 0))
      : 48;
    const dvhShell = document.querySelector('[class*="100dvh"]');
    return {
      overflowX: doc.scrollWidth > doc.clientWidth,
      hasDvhShell: Boolean(dvhShell),
      avifCount: avifs.length,
      imgCount: imgs.length,
      needAvifOk: !needAvif || avifs.length > 0,
      minControlH,
    };
  }, expectAvif);
}

test.describe("CORE_ZERO 08C.1 — Integração Mobile Polish, AVIF/WebP Canônicos e Evidências", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
  });

  test("Rotas públicas: AVIF canônico, 100dvh, inputs 16px, touch >=48px, CSP e axe-core", async ({ browser }) => {
    test.setTimeout(150_000);
    const cspErrors: string[] = [];

    for (const [w, h] of [
      [360, 800],
      [390, 844],
      [430, 932],
      [768, 1024],
      [1440, 900],
    ] as const) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      attachCspListener(page, cspErrors);

      const res = await page.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
      expect(res?.headers()["content-security-policy"] ?? "").not.toContain("'unsafe-eval'");
      const m = await checkMetrics(page, true);
      expect(m.overflowX, `Overflow Home ${w}x${h}`).toBe(false);
      expect(m.hasDvhShell).toBe(true);
      expect(m.needAvifOk, `AVIF ausente na Home ${w}x${h}`).toBe(true);
      if (w === 390 || w === 1440) await assertCleanAxe(page, `Home ${w}x${h}`);
      await page.screenshot({ path: path.join(SHOT_DIR, `home-${w}x${h}.png`), fullPage: true });
      await ctx.close();
    }

    for (const [w, h] of [
      [390, 844],
      [768, 1024],
      [1440, 900],
    ] as const) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      attachCspListener(page, cspErrors);
      await page.goto(`${PLAYER_ORIGIN}/catalog`, { waitUntil: "networkidle" });
      const m = await checkMetrics(page, true);
      expect(m.overflowX, `Overflow Catálogo ${w}x${h}`).toBe(false);
      expect(m.needAvifOk, `AVIF ausente no Catálogo ${w}x${h}`).toBe(true);
      if (w === 390) await assertCleanAxe(page, "Catalog 390x844");
      await page.screenshot({ path: path.join(SHOT_DIR, `catalog-${w}x${h}.png`), fullPage: true });
      await ctx.close();
    }

    for (const route of ["/login", "/register"] as const) {
      const viewports = route === "/login" ? ([[390, 844], [1440, 900]] as const) : ([[390, 844]] as const);
      for (const [w, h] of viewports) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h } });
        const page = await ctx.newPage();
        attachCspListener(page, cspErrors);
        await page.goto(`${PLAYER_ORIGIN}${route}`, { waitUntil: "networkidle" });
        const m = await checkMetrics(page, true);
        expect(m.overflowX).toBe(false);
        expect(m.hasDvhShell).toBe(true);
        expect(m.needAvifOk).toBe(true);
        const inputAudit = await page.evaluate(() =>
          Array.from(document.querySelectorAll("input:not([type='hidden']):not([type='checkbox'])")).map((el) => ({
            fontPx: parseFloat(getComputedStyle(el).fontSize),
            heightPx: Math.round(el.getBoundingClientRect().height),
          })),
        );
        for (const item of inputAudit) {
          expect(item.fontPx, `${route} input fontSize`).toBeGreaterThanOrEqual(16);
          expect(item.heightPx, `${route} input height`).toBeGreaterThanOrEqual(48);
        }
        const submitH = await page.locator('button[type="submit"]').first().evaluate((el) => Math.round(el.getBoundingClientRect().height));
        expect(submitH).toBeGreaterThanOrEqual(48);
        await assertCleanAxe(page, `${route} ${w}x${h}`);
        await page.screenshot({ path: path.join(SHOT_DIR, `${route.slice(1)}-${w}x${h}.png`), fullPage: true });
        await ctx.close();
      }
    }

    expect(cspErrors).toEqual([]);
  });

  test("Área autenticada, 4 palcos integrados e Backoffice :3410", async ({ browser }) => {
    test.setTimeout(150_000);
    const cspErrors: string[] = [];

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    attachCspListener(page, cspErrors);

    await page.goto(`${PLAYER_ORIGIN}/login`, { waitUntil: "networkidle" });
    await page.getByLabel("E-mail sintético").fill("player.alpha@lab.igaming.test");
    await page.locator('input[autocomplete="current-password"]').fill(LAB_PASSWORD);
    await page.getByRole("button", { name: /^Entrar$/i }).click();
    await page.waitForURL(`${PLAYER_ORIGIN}/wallet`);
    await expect(page.locator("main").getByText(/FCRED/).first()).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "wallet-390x844.png"), fullPage: true });

    for (const [slug, urlPath] of [
      ["profile", "/profile"],
      ["history", "/history"],
      ["studio", "/simulation"],
    ] as const) {
      await page.goto(`${PLAYER_ORIGIN}${urlPath}`, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.screenshot({ path: path.join(SHOT_DIR, `${slug}-390x844.png`), fullPage: true });
    }

    for (const model of ["roulette_eu", "slots_3x1", "dice", "coinflip"] as const) {
      const res = await page.goto(`${PLAYER_ORIGIN}/simulation/${model}`, { waitUntil: "networkidle" });
      expect(res?.headers()["content-security-policy"] ?? "").not.toContain("'unsafe-eval'");
      const stage = page.getByTestId("emerald-presentation-stage");
      await expect(stage).toBeVisible();
      await stage.scrollIntoViewIfNeeded();
      if (model === "roulette_eu" || model === "slots_3x1") {
        await stage
          .locator('[data-testid="roulette-pixi-canvas"], [data-testid="slots-pixi-stage"] canvas, [data-testid="roulette-svg-stage"], [data-testid="slots-svg-stage"]')
          .first()
          .waitFor({ state: "visible" });
      }
      await page.waitForTimeout(250);
      if (model === "roulette_eu") await assertCleanAxe(page, "Roulette 390x844");
      await page.screenshot({ path: path.join(SHOT_DIR, `stage-${model}-390x844.png`), fullPage: true });
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [slug, urlPath] of [
      ["wallet", "/wallet"],
      ["profile", "/profile"],
      ["studio", "/simulation"],
      ["stage-roulette_eu", "/simulation/roulette_eu"],
      ["stage-coinflip", "/simulation/coinflip"],
    ] as const) {
      await page.goto(`${PLAYER_ORIGIN}${urlPath}`, { waitUntil: "networkidle" });
      if (slug.startsWith("stage-")) {
        await page.getByTestId("emerald-presentation-stage").scrollIntoViewIfNeeded();
        await page.waitForTimeout(350);
      }
      await page.screenshot({ path: path.join(SHOT_DIR, `${slug}-1440x900.png`), fullPage: true });
    }
    await ctx.close();

    const aCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const aPage = await aCtx.newPage();
    await aPage.goto(`${ADMIN_ORIGIN}/login`, { waitUntil: "networkidle" });
    await aPage.fill("#admin-email", "superadmin@lab.igaming.test");
    await aPage.fill("#admin-password", LAB_PASSWORD);
    await aPage.click('button[type="submit"]');
    await expect(aPage.locator("#admin-totp")).toBeVisible();
    await aPage.fill("#admin-totp", generateSeededTotp("usr_superadmin_01"));
    await aPage.click('button[type="submit"]');
    await aPage.waitForURL(`${ADMIN_ORIGIN}/backoffice`);
    await expect(aPage.getByText("Player Frontend (Terminal 3 · :3402)")).toBeVisible();
    await expect(aPage.getByText("LOGIN_MFA_VERIFIED").first()).toBeVisible();
    await aPage.screenshot({ path: path.join(SHOT_DIR, "backoffice-1440x900.png"), fullPage: true });
    await aPage.setViewportSize({ width: 390, height: 844 });
    await aPage.screenshot({ path: path.join(SHOT_DIR, "backoffice-390x844.png"), fullPage: true });
    await aCtx.close();

    expect(cspErrors).toEqual([]);
  });
});
