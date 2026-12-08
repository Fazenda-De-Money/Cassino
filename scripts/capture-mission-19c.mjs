import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("/home/curto-circuito/Documentos/DEV/Cassino/apps/player/node_modules/playwright");
const AxeBuilder = require("/home/curto-circuito/Documentos/DEV/Cassino/apps/player/node_modules/@axe-core/playwright").default;

const PLAYER_BASE = "http://127.0.0.1:3002";
const BACKOFFICE_BASE = "http://127.0.0.1:3000";
const REPORT_DIR = "/home/curto-circuito/Documentos/DEV/Cassino/reports/mission-19c";
const AFTER_DIR = path.join(REPORT_DIR, "after");
const VIDEO_DIR = path.join(REPORT_DIR, "videos");

fs.mkdirSync(AFTER_DIR, { recursive: true });
fs.mkdirSync(VIDEO_DIR, { recursive: true });

const SCREENSHOT_TARGETS = [
  { name: "home-desktop.png", url: `${PLAYER_BASE}/`, viewport: { width: 1440, height: 900 } },
  { name: "home-mobile.png", url: `${PLAYER_BASE}/`, viewport: { width: 390, height: 844 } },
  { name: "catalog-desktop.png", url: `${PLAYER_BASE}/catalog`, viewport: { width: 1440, height: 900 } },
  { name: "catalog-mobile.png", url: `${PLAYER_BASE}/catalog`, viewport: { width: 390, height: 844 } },
  { name: "login-desktop.png", url: `${PLAYER_BASE}/login`, viewport: { width: 1440, height: 900 } },
  { name: "login-mobile.png", url: `${PLAYER_BASE}/login`, viewport: { width: 390, height: 844 } },
  { name: "register-desktop.png", url: `${PLAYER_BASE}/register`, viewport: { width: 1440, height: 900 } },
  { name: "recover-desktop.png", url: `${PLAYER_BASE}/recover`, viewport: { width: 1440, height: 900 } },
  { name: "account-desktop.png", url: `${PLAYER_BASE}/account`, viewport: { width: 1440, height: 900 } },
  { name: "account-mobile.png", url: `${PLAYER_BASE}/account`, viewport: { width: 390, height: 844 } },
  { name: "account-profile-desktop.png", url: `${PLAYER_BASE}/account/profile`, viewport: { width: 1440, height: 900 } },
  { name: "account-security-desktop.png", url: `${PLAYER_BASE}/account/security`, viewport: { width: 1440, height: 900 } },
  { name: "account-preferences-desktop.png", url: `${PLAYER_BASE}/account/preferences`, viewport: { width: 1440, height: 900 } },
  { name: "account-history-desktop.png", url: `${PLAYER_BASE}/account/history`, viewport: { width: 1440, height: 900 } },
  { name: "account-privacy-desktop.png", url: `${PLAYER_BASE}/account/privacy`, viewport: { width: 1440, height: 900 } },
  { name: "account-responsible-use-desktop.png", url: `${PLAYER_BASE}/account/responsible-use`, viewport: { width: 1440, height: 900 } },
  { name: "account-notifications-desktop.png", url: `${PLAYER_BASE}/account/notifications`, viewport: { width: 1440, height: 900 } },
  { name: "account-support-desktop.png", url: `${PLAYER_BASE}/account/support`, viewport: { width: 1440, height: 900 } },
  { name: "demo-guardian-lynx-desktop.png", url: `${PLAYER_BASE}/demos/guardian-lynx`, viewport: { width: 1440, height: 900 } },
  { name: "demo-jade-hare-desktop.png", url: `${PLAYER_BASE}/demos/jade-hare`, viewport: { width: 1440, height: 900 } },
  { name: "diagnostics-desktop.png", url: `${PLAYER_BASE}/diagnostics`, viewport: { width: 1440, height: 900 } },
  { name: "backoffice-login-desktop.png", url: `${BACKOFFICE_BASE}/login`, viewport: { width: 1440, height: 900 } },
  { name: "backoffice-login-mobile.png", url: `${BACKOFFICE_BASE}/login`, viewport: { width: 390, height: 844 } },
];

const MATRIX_VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 768, height: 1024 },
  { width: 820, height: 1180 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

const AXE_PAGES = [
  { id: "player-home", url: `${PLAYER_BASE}/` },
  { id: "player-catalog", url: `${PLAYER_BASE}/catalog` },
  { id: "player-login", url: `${PLAYER_BASE}/login` },
  { id: "player-account", url: `${PLAYER_BASE}/account` },
  { id: "player-preferences", url: `${PLAYER_BASE}/account/preferences` },
  { id: "player-support", url: `${PLAYER_BASE}/account/support` },
  { id: "backoffice-login", url: `${BACKOFFICE_BASE}/login` },
];

async function run() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "/usr/bin/google-chrome",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const pageErrors = [];
  const brokenAssets = [];
  const timings = [];

  try {
    // 1. Screenshots + timings + error listeners
    for (const target of SCREENSHOT_TARGETS) {
      const ctx = await browser.newContext({ viewport: target.viewport });
      const page = await ctx.newPage();
      page.on("pageerror", (err) => pageErrors.push({ page: target.name, error: String(err) }));
      page.on("response", (res) => {
        const u = res.url();
        const isApi = u.includes("/api/");
        if (!isApi && res.status() >= 400) {
          brokenAssets.push({ page: target.name, url: u, status: res.status() });
        }
      });

      const t0 = Date.now();
      await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForLoadState("load", { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(700);
      const elapsedMs = Date.now() - t0;

      const overflowX = await page.evaluate(() => {
        return Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth);
      });

      await page.screenshot({ path: path.join(AFTER_DIR, target.name), fullPage: false });
      timings.push({ name: target.name, url: target.url, elapsedMs, overflowX });
      await ctx.close();
    }

    // 2. Responsive matrix (10 viewports x 4 routes)
    const matrix = [];
    for (const vp of MATRIX_VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      for (const route of ["/", "/catalog", "/account", "/login"]) {
        await page.goto(`${PLAYER_BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.waitForTimeout(350);
        const dims = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        matrix.push({
          viewport: `${vp.width}x${vp.height}`,
          route,
          scrollWidth: dims.scrollWidth,
          clientWidth: dims.clientWidth,
          overflowX: Math.max(0, dims.scrollWidth - dims.clientWidth),
        });
      }
      await ctx.close();
    }
    fs.writeFileSync(path.join(REPORT_DIR, "responsive-matrix.json"), JSON.stringify(matrix, null, 2));

    // 3. Axe accessibility audit
    const axeSummary = [];
    for (const target of AXE_PAGES) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForTimeout(600);
      const result = await new AxeBuilder({ page }).analyze();
      const seriousOrCritical = result.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious",
      );
      axeSummary.push({
        id: target.id,
        url: target.url,
        violationCount: result.violations.length,
        seriousOrCriticalCount: seriousOrCritical.length,
        violations: seriousOrCritical.map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: v.nodes.length,
        })),
      });
      await ctx.close();
    }
    fs.writeFileSync(path.join(REPORT_DIR, "axe-results.json"), JSON.stringify(axeSummary, null, 2));

    // 4. Short interaction videos (.webm)
    async function recordVideo(outName, fn) {
      const tmpDir = path.join(VIDEO_DIR, `_tmp_${outName}`);
      fs.mkdirSync(tmpDir, { recursive: true });
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        recordVideo: { dir: tmpDir, size: { width: 1280, height: 800 } },
      });
      const page = await ctx.newPage();
      await fn(page);
      const vid = page.video();
      await ctx.close();
      if (vid) {
        const srcPath = await vid.path();
        fs.renameSync(srcPath, path.join(VIDEO_DIR, outName));
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    await recordVideo("flow-home-catalog-favorite.webm", async (page) => {
      await page.goto(`${PLAYER_BASE}/`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      const favButtons = page.locator('button[aria-label^="Favoritar "]');
      if ((await favButtons.count()) > 0) {
        await favButtons.first().click();
        await page.waitForTimeout(350);
      }
      await page.goto(`${PLAYER_BASE}/catalog?filter=favorites`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(600);
    });

    await recordVideo("flow-auth-tabs.webm", async (page) => {
      await page.goto(`${PLAYER_BASE}/login`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      await page.getByRole("button", { name: "Cadastre-se" }).click();
      await page.waitForTimeout(500);
      await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
      await page.waitForTimeout(450);
      await page.getByRole("button", { name: "Esqueceu sua senha?" }).click();
      await page.waitForTimeout(500);
    });

    await recordVideo("flow-account-center.webm", async (page) => {
      await page.goto(`${PLAYER_BASE}/account`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      await page.goto(`${PLAYER_BASE}/account/preferences`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(450);
      await page.getByRole("button", { name: "Claro Acessível" }).click();
      await page.waitForTimeout(400);
      await page.getByRole("button", { name: "Escuro Esmeralda" }).click();
      await page.waitForTimeout(400);
      await page.goto(`${PLAYER_BASE}/account/support`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
    });

    const perfReport = {
      generatedAt: new Date().toISOString(),
      playerBase: PLAYER_BASE,
      backofficeBase: BACKOFFICE_BASE,
      screenshotCount: timings.length,
      pageErrorCount: pageErrors.length,
      brokenAssetCount: brokenAssets.length,
      maxOverflowX: Math.max(0, ...matrix.map((m) => m.overflowX)),
      axeSeriousOrCriticalTotal: axeSummary.reduce((acc, a) => acc + a.seriousOrCriticalCount, 0),
      pageErrors,
      brokenAssets,
      timings,
    };
    fs.writeFileSync(path.join(REPORT_DIR, "performance-report.json"), JSON.stringify(perfReport, null, 2));
    console.log(JSON.stringify({
      screenshots: perfReport.screenshotCount,
      pageErrors: perfReport.pageErrorCount,
      brokenAssets: perfReport.brokenAssetCount,
      maxOverflowX: perfReport.maxOverflowX,
      axeSeriousOrCriticalTotal: perfReport.axeSeriousOrCriticalTotal,
    }));
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
