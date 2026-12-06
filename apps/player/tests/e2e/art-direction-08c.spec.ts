import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PLAYER_ORIGIN = process.env.PLAYER_ORIGIN || "http://player.localhost:3402";
const ADMIN_ORIGIN = process.env.ADMIN_ORIGIN || "http://admin.localhost:3410";
const LAB_PASSWORD = process.env.IGC_LAB_DEFAULT_PASSWORD || "LabZero#2026!";
const AFTER_DIR = path.resolve(process.cwd(), "../../docs/design/screenshots/08c/after");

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

function attachCspListener(page: Page, errors: string[]) {
  page.on("console", (msg) => {
    const t = msg.text();
    if (/Content Security Policy|unsafe-eval|EvalError/i.test(t)) errors.push(t);
  });
  page.on("pageerror", (err) => {
    if (/Content Security Policy|unsafe-eval|EvalError/i.test(err.message)) errors.push(err.message);
  });
}

async function assertCleanAxe(page: Page, label: string) {
  const res = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const severe = res.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(severe, `${label}: violações WCAG AA`).toEqual([]);
}

test.describe("CORE_ZERO 08C — Direção Artística Esmeralda, CSP Estrita & Baseline AFTER", () => {
  test.beforeAll(() => {
    fs.mkdirSync(AFTER_DIR, { recursive: true });
  });

  test("CSP estrita sem unsafe-eval, WebGL Pixi + SVG fallback, zero colisões e WCAG AA", async ({ browser }) => {
    test.setTimeout(120_000);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const cspErrors: string[] = [];
    attachCspListener(page, cspErrors);

    const homeRes = await page.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    const homeCsp = homeRes?.headers()["content-security-policy"] ?? "";
    expect(homeCsp).toContain("default-src 'self'");
    expect(homeCsp).not.toContain("'unsafe-eval'");
    await expect(page.locator("[data-model-card]")).toHaveCount(4);
    await expect(page.locator("aside")).toHaveCount(0);
    await assertCleanAxe(page, "Home Dark 1440");

    await page.getByRole("button", { name: "Ativar tema claro" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.waitForTimeout(300);
    await assertCleanAxe(page, "Home Light 1440");
    await page.getByRole("button", { name: "Ativar tema escuro" }).click();
    await page.waitForTimeout(300);

    await page.goto(`${PLAYER_ORIGIN}/catalog`, { waitUntil: "networkidle" });
    await assertCleanAxe(page, "Catalog Dark 1440");

    for (const model of [
      { id: "roulette_eu", fallbackId: "roulette-svg-stage" },
      { id: "slots_3x1", fallbackId: "slots-svg-stage" },
    ] as const) {
      const res = await page.goto(`${PLAYER_ORIGIN}/simulation/${model.id}`, { waitUntil: "networkidle" });
      const csp = res?.headers()["content-security-policy"] ?? "";
      expect(csp).not.toContain("'unsafe-eval'");
      await expect(page.getByTestId("emerald-presentation-stage")).toBeVisible();
      await page.getByTestId("toggle-fallback-btn").click();
      await expect(page.getByTestId("fallback-active-notice")).toBeVisible();
      await expect(page.getByTestId(model.fallbackId)).toBeVisible();
      await page.getByTestId("toggle-fallback-btn").click();
    }

    expect(cspErrors).toEqual([]);
    await ctx.close();
  });

  test("Responsividade mobile/tablet sem colisões + captura full-page AFTER", async ({ browser }) => {
    test.setTimeout(120_000);
    const cspErrors: string[] = [];

    for (const [w, h] of [
      [1440, 900],
      [1920, 1080],
      [360, 800],
      [390, 844],
      [430, 932],
      [768, 1024],
    ] as const) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      attachCspListener(page, cspErrors);
      await page.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });

      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const heroLinks = Array.from(document.querySelectorAll('[data-shell-banner="emerald-hero"] a'));
        const interactives = Array.from(document.querySelectorAll("main a, main button, main input, main select"));
        return {
          overflowX: doc.scrollWidth > doc.clientWidth,
          asides: document.querySelectorAll("aside").length,
          minTarget: Math.min(...interactives.map((el) => el.getBoundingClientRect().height)),
          heroBottomOverlap: heroLinks.some((a) => {
            const r = a.getBoundingClientRect();
            const banner = a.closest('[data-shell-banner="emerald-hero"]')?.getBoundingClientRect();
            return banner ? r.bottom > banner.bottom : false;
          }),
        };
      });

      expect(metrics.overflowX, `Overflow horizontal em ${w}x${h}`).toBe(false);
      expect(metrics.asides).toBe(0);
      expect(metrics.minTarget).toBeGreaterThanOrEqual(44);
      expect(metrics.heroBottomOverlap).toBe(false);
      await page.screenshot({ path: path.join(AFTER_DIR, `home-${w}x${h}.png`), fullPage: true });
      await ctx.close();
    }

    for (const [w, h] of [
      [1440, 900],
      [390, 844],
      [768, 1024],
    ] as const) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      attachCspListener(page, cspErrors);
      await page.goto(`${PLAYER_ORIGIN}/catalog`, { waitUntil: "networkidle" });
      await page.screenshot({ path: path.join(AFTER_DIR, `catalog-${w}x${h}.png`), fullPage: true });
      if (w === 1440) {
        await page.goto(`${PLAYER_ORIGIN}/simulation/roulette_eu`, { waitUntil: "networkidle" });
        await page.screenshot({ path: path.join(AFTER_DIR, "roulette-1440x900.png"), fullPage: true });
      }
      await ctx.close();
    }

    const aCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const aPage = await aCtx.newPage();
    await aPage.goto(`${ADMIN_ORIGIN}/login`, { waitUntil: "networkidle" });
    await aPage.fill("#admin-email", "admin.two@lab.igaming.test");
    await aPage.fill("#admin-password", LAB_PASSWORD);
    await aPage.click('button[type="submit"]');
    await expect(aPage.locator("#admin-totp")).toBeVisible();
    await aPage.fill("#admin-totp", generateSeededTotp("usr_admin_02"));
    await aPage.click('button[type="submit"]');
    await aPage.waitForURL(`${ADMIN_ORIGIN}/backoffice`);
    await expect(aPage.getByText("Player Frontend (Terminal 3 · :3402)")).toBeVisible();
    await expect(aPage.getByText("LOGIN_MFA_VERIFIED").first()).toBeVisible();
    await aPage.screenshot({ path: path.join(AFTER_DIR, "admin-1440x900.png"), fullPage: true });
    await aCtx.close();

    expect(cspErrors).toEqual([]);
  });
});
