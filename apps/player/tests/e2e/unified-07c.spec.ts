import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PLAYER_ORIGIN = process.env.PLAYER_ORIGIN || "http://player.localhost:3402";
const ADMIN_ORIGIN = process.env.ADMIN_ORIGIN || "http://admin.localhost:3410";
const LAB_PASSWORD = process.env.IGC_LAB_DEFAULT_PASSWORD || "LabZero#2026!";

const SHOT_DIR = path.resolve(process.cwd(), "../../docs/integration/screenshots/07c");
const VIDEO_DIR = path.resolve(process.cwd(), "../../docs/integration/evidence/07c");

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

async function assertCleanA11yAndCsp(page: Page, cspErrors: string[], label: string) {
  expect(cspErrors, `${label}: erros CSP inesperados`).toEqual([]);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const severe = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(severe, `${label}: violações WCAG AA críticas/sérias`).toEqual([]);
}

function attachCspListener(page: Page, bucket: string[]) {
  page.on("console", (msg) => {
    const txt = msg.text();
    if (/Content Security Policy|unsafe-eval|EvalError/i.test(txt)) bucket.push(txt);
  });
  page.on("pageerror", (err) => {
    if (/Content Security Policy|unsafe-eval|EvalError/i.test(err.message)) bucket.push(err.message);
  });
}

test.describe("CORE_ZERO 07C — Jornadas Unificadas A-I, 8 Resoluções & Walkthrough", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    fs.mkdirSync(VIDEO_DIR, { recursive: true });
  });

  test("Jornadas A-I integradas em :3402/:3410 + Walkthrough Video + axe-core", async ({ browser }) => {
    test.setTimeout(180_000);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const framesDir = path.join(VIDEO_DIR, "cdp-frames");
    fs.rmSync(framesDir, { recursive: true, force: true });
    fs.mkdirSync(framesDir, { recursive: true });
    let frameIdx = 0;
    const cdp = await ctx.newCDPSession(page);
    cdp.on("Page.screencastFrame", async (evt) => {
      const idx = frameIdx++;
      fs.writeFileSync(
        path.join(framesDir, `frame-${String(idx).padStart(5, "0")}.jpg`),
        Buffer.from(evt.data, "base64"),
      );
      await cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 82,
      maxWidth: 1280,
      maxHeight: 720,
      everyNthFrame: 2,
    });
    const cspErrors: string[] = [];
    attachCspListener(page, cspErrors);

    // JORNADA A: Visitante explora Home e Catálogo com busca e filtros
    await page.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.locator("aside").count()).toBe(0);
    await page.screenshot({ path: path.join(SHOT_DIR, "desktop-1280x720-home.png"), fullPage: true });
    await assertCleanA11yAndCsp(page, cspErrors, "J-A Home");

    await page.goto(`${PLAYER_ORIGIN}/catalog`, { waitUntil: "networkidle" });
    await expect(page.locator('a[href="/simulation/roulette_eu"]').first()).toBeVisible();
    await page.getByLabel("Buscar modelo ou regra").fill("Dado");
    await expect(page.locator('a[href="/simulation/dice"]').first()).toBeVisible();
    await page.getByLabel("Buscar modelo ou regra").fill("");
    await assertCleanA11yAndCsp(page, cspErrors, "J-A Catalog");

    // JORNADA B: Login real em player.localhost:3402 e consultas read-only FCRED/PAM
    await page.goto(`${PLAYER_ORIGIN}/login`, { waitUntil: "networkidle" });
    await page.getByLabel("E-mail sintético").fill("player.alpha@lab.igaming.test");
    await page.locator('input[autocomplete="current-password"]').fill(LAB_PASSWORD);
    await page.getByRole("button", { name: /^Entrar$/i }).click();
    await page.waitForURL(`${PLAYER_ORIGIN}/wallet`);
    await expect(page.getByText(/FCRED/).first()).toBeVisible();

    const pCookies = await ctx.cookies(PLAYER_ORIGIN);
    expect(pCookies.some((c) => c.name === "cz_player_access" && c.httpOnly && c.domain === "player.localhost")).toBe(true);

    await page.goto(`${PLAYER_ORIGIN}/profile`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto(`${PLAYER_ORIGIN}/history`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // JORNADAS C, D, E: 4 palcos integrados em /simulation/[model], animação, cancelar e replay sem CSP errors
    const models = [
      { id: "roulette_eu", stageSelector: '[data-testid="roulette-pixi-stage"], [data-testid="roulette-svg-stage"]', fallbackTestId: "roulette-svg-stage", hasFallbackToggle: true },
      { id: "slots_3x1", stageSelector: '[data-testid="slots-pixi-stage"], [data-testid="slots-svg-stage"]', fallbackTestId: "slots-svg-stage", hasFallbackToggle: true },
      { id: "dice", stageSelector: '[data-testid="dice-stage"]', fallbackTestId: "dice-stage", hasFallbackToggle: false },
      { id: "coinflip", stageSelector: '[data-testid="coinflip-stage"]', fallbackTestId: "coinflip-stage", hasFallbackToggle: false },
    ] as const;

    for (const m of models) {
      await page.goto(`${PLAYER_ORIGIN}/simulation/${m.id}`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("emerald-presentation-stage")).toBeVisible();
      await expect(page.locator(m.stageSelector).first()).toBeVisible();
      if (m.hasFallbackToggle) {
        await page.getByTestId("toggle-fallback-btn").click();
        await expect(page.getByTestId("fallback-active-notice")).toBeVisible();
        await expect(page.getByTestId(m.fallbackTestId)).toBeVisible();
        await page.getByTestId("toggle-fallback-btn").click();
      }
      await page.getByTestId("start-demo-btn").click();
      await page.getByTestId("cancel-demo-btn").click();
      await expect(page.getByTestId("visual-state-badge")).toContainText("CANCELLED");
      await page.getByTestId("start-demo-btn").click();
      await page.getByTestId("skip-result-btn").click();
      await expect(page.getByTestId("visual-state-badge")).toContainText("COMPLETED");
      await page.getByTestId("replay-result-btn").click();
      await expect(page.getByTestId("visual-state-badge")).toContainText(/PLAYING|REVEALING|COMPLETED/);
    }
    await assertCleanA11yAndCsp(page, cspErrors, "J-CDE Simulations");

    // JORNADA F: Estúdio e Verificação
    await page.goto(`${PLAYER_ORIGIN}/simulation`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto(`${PLAYER_ORIGIN}/verification`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // JORNADA I: Player autenticado recebe negação ao tentar acessar Admin
    const adminDeniedPage = await page.goto(`${ADMIN_ORIGIN}/backoffice`, { waitUntil: "networkidle" });
    expect(adminDeniedPage?.url() ?? page.url()).toContain(`${ADMIN_ORIGIN}/login`);
    const adminApiDenied = await ctx.request.get(`${ADMIN_ORIGIN}/api/v1/admin/dashboard`);
    expect([401, 403]).toContain(adminApiDenied.status());
    expect((await page.goto(`${ADMIN_ORIGIN}/player`))?.status()).toBe(404);
    expect((await page.goto(`${ADMIN_ORIGIN}/register`))?.status()).toBe(404);

    // JORNADA G: Encerramento real da sessão no Player
    await page.goto(`${PLAYER_ORIGIN}/wallet`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Sair$/i }).click();
    await page.waitForURL(`${PLAYER_ORIGIN}/login`);

    // JORNADA H: Admin autentica em admin.localhost:3410 com MFA obrigatório
    await page.goto(`${ADMIN_ORIGIN}/login`, { waitUntil: "networkidle" });
    await page.fill("#admin-email", "admin.one@lab.igaming.test");
    await page.fill("#admin-password", LAB_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page.locator("#admin-totp")).toBeVisible();
    await page.fill("#admin-totp", generateSeededTotp("usr_admin_01"));
    await page.click('button[type="submit"]');
    await page.waitForURL(`${ADMIN_ORIGIN}/backoffice`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: path.join(SHOT_DIR, "desktop-1440x900-admin.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 720 });

    for (const adminRoute of [
      "/backoffice",
      "/backoffice/users",
      "/backoffice/permissions",
      "/backoffice/sessions",
      "/backoffice/catalog",
      "/backoffice/content",
      "/backoffice/reports",
      "/backoffice/reconciliation",
      "/backoffice/security-alerts",
      "/backoffice/audit",
    ]) {
      await page.goto(`${ADMIN_ORIGIN}${adminRoute}`, { waitUntil: "networkidle" });
      await expect(page).toHaveURL(`${ADMIN_ORIGIN}${adminRoute}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    await assertCleanA11yAndCsp(page, cspErrors, "J-H Admin");

    await cdp.send("Page.stopScreencast").catch(() => {});
    await page.close();
    await ctx.close();
    if (frameIdx > 0) {
      const ffmpegBin = fs.existsSync("/home/curto-circuito/.local/bin/ffmpeg")
        ? "/home/curto-circuito/.local/bin/ffmpeg"
        : "ffmpeg";
      execFileSync(
        ffmpegBin,
        [
          "-y",
          "-framerate",
          "8",
          "-i",
          path.join(framesDir, "frame-%05d.jpg"),
          "-c:v",
          "libvpx",
          "-b:v",
          "1M",
          path.join(VIDEO_DIR, "walkthrough-07c.webm"),
        ],
        { stdio: "ignore" },
      );
    }
    fs.rmSync(framesDir, { recursive: true, force: true });
    expect(fs.existsSync(path.join(VIDEO_DIR, "walkthrough-07c.webm"))).toBe(true);
  });

  test("Screenshots em 8 resoluções Desktop (1280..1920), Mobile (360..430) e Tablet (768/1024)", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const cspErrors: string[] = [];

    // Desktop 1440x900 (telas integradas)
    const dCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const dPage = await dCtx.newPage();
    attachCspListener(dPage, cspErrors);
    for (const [slug, route] of [
      ["desktop-1440x900-home.png", "/"],
      ["desktop-1440x900-catalog.png", "/catalog"],
      ["desktop-1440x900-sim-roulette.png", "/simulation/roulette_eu"],
      ["desktop-1440x900-sim-slots.png", "/simulation/slots_3x1"],
      ["desktop-1440x900-sim-dice.png", "/simulation/dice"],
      ["desktop-1440x900-sim-coinflip.png", "/simulation/coinflip"],
      ["desktop-1440x900-studio.png", "/simulation"],
      ["desktop-1440x900-wallet.png", "/wallet"],
    ] as const) {
      await dPage.goto(`${PLAYER_ORIGIN}${route}`, { waitUntil: "networkidle" });
      await dPage.screenshot({ path: path.join(SHOT_DIR, slug), fullPage: true });
    }
    await dPage.setViewportSize({ width: 1920, height: 1080 });
    await dPage.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    await dPage.screenshot({ path: path.join(SHOT_DIR, "desktop-1920x1080-home.png"), fullPage: true });
    await dCtx.close();

    // Mobile 360x800, 390x844 (+ drawer + roulette), 430x932
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mCtx.newPage();
    attachCspListener(mPage, cspErrors);
    await mPage.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    await mPage.screenshot({ path: path.join(SHOT_DIR, "mobile-390x844-home.png"), fullPage: true });
    await assertCleanA11yAndCsp(mPage, cspErrors, "Mobile 390x844 Home");

    await mPage.getByRole("button", { name: /Abrir menu/i }).click();
    await expect(mPage.locator("#cz-mobile-nav-drawer")).toBeVisible();
    await mPage.screenshot({ path: path.join(SHOT_DIR, "mobile-390x844-drawer.png") });
    await mPage.keyboard.press("Escape");

    await mPage.goto(`${PLAYER_ORIGIN}/simulation/roulette_eu`, { waitUntil: "networkidle" });
    await mPage.screenshot({ path: path.join(SHOT_DIR, "mobile-390x844-sim-roulette.png"), fullPage: true });

    await mPage.setViewportSize({ width: 360, height: 800 });
    await mPage.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    await mPage.screenshot({ path: path.join(SHOT_DIR, "mobile-360x800-home.png"), fullPage: true });

    await mPage.setViewportSize({ width: 430, height: 932 });
    await mPage.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    await mPage.screenshot({ path: path.join(SHOT_DIR, "mobile-430x932-home.png"), fullPage: true });
    await mCtx.close();

    // Tablet 768x1024 e 1024x768
    const tCtx = await browser.newContext({ viewport: { width: 768, height: 1024 } });
    const tPage = await tCtx.newPage();
    attachCspListener(tPage, cspErrors);
    await tPage.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    await tPage.screenshot({ path: path.join(SHOT_DIR, "tablet-768x1024-home.png"), fullPage: true });
    await tPage.goto(`${PLAYER_ORIGIN}/simulation/slots_3x1`, { waitUntil: "networkidle" });
    await tPage.screenshot({ path: path.join(SHOT_DIR, "tablet-768x1024-sim-slots.png"), fullPage: true });

    await tPage.setViewportSize({ width: 1024, height: 768 });
    await tPage.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    await tPage.screenshot({ path: path.join(SHOT_DIR, "tablet-1024x768-home.png"), fullPage: true });
    await assertCleanA11yAndCsp(tPage, cspErrors, "Tablet 1024x768 Home");
    await tCtx.close();
  });
});
