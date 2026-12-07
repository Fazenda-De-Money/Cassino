import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLAYER_DIR = path.resolve(__dirname, "..");
const REPO_DIR = path.resolve(PLAYER_DIR, "../..");
const BACKOFFICE_DIR = path.join(REPO_DIR, "apps/backoffice");
const OUT_DIR = path.join(REPO_DIR, "reports/mission-18c");
const TMP_VIDEO_DIR = "/tmp/mission18c-videos";
const CHROME_PATH = "/usr/bin/google-chrome-stable";

const SLUGS = ["emerald-entrance", "guardians", "emerald-motion"];
const VIEWPORTS = [
  { name: "mobile-se", width: 320, height: 568 },
  { name: "mobile-android", width: 360, height: 800 },
  { name: "mobile-ios", width: 390, height: 844 },
  { name: "mobile-plus", width: 430, height: 932 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
  { name: "desktop-fhd", width: 1920, height: 1080 },
];

function spawnNext(cwd, port, extraEnv) {
  const nextBin = path.join(cwd, "node_modules/next/dist/bin/next");
  return spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd,
    env: { ...process.env, ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function waitForUrl(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timeout waiting for ${url}`);
}

async function recordNamedVideo(browser, filename, fn) {
  fs.mkdirSync(TMP_VIDEO_DIR, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: TMP_VIDEO_DIR, size: { width: 1280, height: 720 } },
  });
  const page = await ctx.newPage();
  const vid = page.video();
  await fn(page);
  await ctx.close();
  if (vid) {
    const src = await vid.path();
    fs.copyFileSync(src, path.join(OUT_DIR, filename));
    fs.rmSync(src, { force: true });
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });

  const dbPath = `/tmp/mission18c-pam-${Date.now()}.db`;
  const jwtSecret = crypto.randomBytes(24).toString("hex");
  const bffSecret = crypto.randomBytes(24).toString("hex");

  const backofficeProc = spawnNext(BACKOFFICE_DIR, 3310, {
    NODE_ENV: "production",
    IGC_DB_PATH: dbPath,
    IGC_JWT_SECRET: jwtSecret,
    PAM_INTERNAL_BFF_SECRET: bffSecret,
    IGC_FORCE_SECURE_COOKIE: "false",
  });
  const playerProc = spawnNext(PLAYER_DIR, 3302, {
    NODE_ENV: "production",
    PAM_BASE_URL: "http://127.0.0.1:3310",
    PAM_INTERNAL_BFF_SECRET: bffSecret,
    PLAYER_FORCE_SECURE_COOKIE: "false",
  });

  let browser;
  try {
    await waitForUrl("http://127.0.0.1:3310/auth-preview");
    await waitForUrl("http://127.0.0.1:3302/auth-preview");

    browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });

    const targets = [
      ...SLUGS.map((slug) => ({ kind: "player", slug, url: `http://127.0.0.1:3302/auth-preview/${slug}` })),
      ...SLUGS.map((slug) => ({ kind: "admin", slug, url: `http://127.0.0.1:3310/auth-preview/${slug}` })),
    ];

    const axeResults = [];
    const perfResults = [];
    const viewportMatrix = [];

    for (const target of targets) {
      // 1. Desktop screenshot + Axe + Performance
      const dCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await dCtx.newPage();
      await page.goto(target.url, { waitUntil: "networkidle" });
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT_DIR, `${target.kind}-${target.slug}-desktop-1440x900.png`), fullPage: false });

      const axe = await new AxeBuilder({ page }).analyze();
      const seriousOrCrit = axe.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      axeResults.push({
        target: `${target.kind}/${target.slug}`,
        passes: axe.passes.length,
        totalViolations: axe.violations.length,
        criticalOrSerious: seriousOrCrit.length,
        violations: axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
      });

      const metrics = await page.evaluate(async () => {
        const nav = performance.getEntriesByType("navigation")[0];
        const paints = performance.getEntriesByType("paint");
        const resources = performance.getEntriesByType("resource");
        const fcp = paints.find((p) => p.name === "first-contentful-paint")?.startTime ?? null;
        let frames = 0;
        const start = performance.now();
        await new Promise((resolve) => {
          function tick() {
            frames += 1;
            if (performance.now() - start >= 800) resolve();
            else requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        });
        const elapsed = Math.max(performance.now() - start, 1);
        const bytes = resources.reduce((acc, r) => acc + (r.transferSize || 0), 0);
        return {
          domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
          loadMs: nav ? Math.round(nav.loadEventEnd) : null,
          fcpMs: fcp ? Math.round(fcp) : null,
          resourceCount: resources.length,
          transferBytes: bytes,
          estimatedFps: Math.round((frames * 1000) / elapsed),
        };
      });
      perfResults.push({ target: `${target.kind}/${target.slug}`, ...metrics });
      await dCtx.close();

      // 2. Mobile 390x844 screenshot
      const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const mPage = await mCtx.newPage();
      await mPage.goto(target.url, { waitUntil: "networkidle" });
      await mPage.waitForTimeout(450);
      await mPage.screenshot({ path: path.join(OUT_DIR, `${target.kind}-${target.slug}-mobile-390x844.png`), fullPage: false });
      await mCtx.close();

      // 3. 7 Viewport matrix + keyboard + reducedMotion static fallback
      for (const vp of VIEWPORTS) {
        const vCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        const vPage = await vCtx.newPage();
        await vPage.goto(target.url, { waitUntil: "load" });
        await vPage.waitForTimeout(200);
        const check = await vPage.evaluate(() => {
          const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
          const controls = Array.from(document.querySelectorAll("button, a, input, select")).filter(
            (el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0,
          );
          const undersized = controls.filter((el) => el.getBoundingClientRect().height < 43.5).length;
          return {
            overflow,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            undersizedControls: undersized,
          };
        });
        await vPage.keyboard.press("Tab");
        const activeTag = await vPage.evaluate(() => document.activeElement?.tagName ?? "NONE");
        viewportMatrix.push({ target: `${target.kind}/${target.slug}`, viewport: vp.name, ...check, activeTag });
        await vCtx.close();
      }

      const rCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });
      const rPage = await rCtx.newPage();
      await rPage.goto(`${target.url}?static=1`, { waitUntil: "networkidle" });
      await rPage.waitForFunction(
        () => document.querySelector("[data-auth-static]")?.getAttribute("data-auth-static") === "true",
        null,
        { timeout: 5000 },
      );
      const staticAttr = await rPage.locator("[data-auth-static]").first().getAttribute("data-auth-static");
      viewportMatrix.push({ target: `${target.kind}/${target.slug}`, viewport: "reduced-motion", staticAttr });
      await rCtx.close();
    }

    // 4. Record 6 videos (2 per Player proposal: animation + microinteractions)
    for (const slug of SLUGS) {
      const url = `http://127.0.0.1:3302/auth-preview/${slug}`;
      await recordNamedVideo(browser, `video-animation-${slug}.webm`, async (page) => {
        await page.goto(url, { waitUntil: "networkidle" });
        await page.waitForTimeout(1600);
        await page.mouse.move(320, 260, { steps: 12 });
        await page.waitForTimeout(700);
        await page.mouse.move(540, 380, { steps: 12 });
        if (slug === "guardians") {
          for (const g of ["Touro Obsidiana", "Guardião Lynx", "Lebre de Jade", "Tríade"]) {
            await page.getByRole("button", { name: g, exact: true }).click();
            await page.waitForTimeout(550);
          }
        } else {
          await page.waitForTimeout(1200);
        }
      });

      await recordNamedVideo(browser, `video-microinteractions-${slug}.webm`, async (page) => {
        await page.goto(url, { waitUntil: "networkidle" });
        await page.waitForTimeout(450);
        await page.getByRole("button", { name: "Cadastre-se", exact: true }).click();
        await page.waitForTimeout(350);
        await page.getByLabel("Nome", { exact: true }).fill("L");
        await page.waitForTimeout(250);
        await page.getByLabel("Nome", { exact: true }).fill("Lucas");
        await page.getByLabel("Sobrenome", { exact: true }).fill("Almeida");
        await page.getByLabel("E-mail", { exact: true }).fill("verif18c@exemplo.test");
        await page.getByLabel("Senha (mínimo 6 caracteres)").fill("abcdef");
        await page.waitForTimeout(400);
        await page.getByLabel("Senha (mínimo 6 caracteres)").fill("TesteA");
        await page.getByRole("button", { name: /Mostrar caracteres/i }).first().click();
        await page.waitForTimeout(350);
        await page.getByRole("button", { name: "Entrar", exact: true }).click();
        await page.waitForTimeout(350);
        await page.getByRole("button", { name: "Esqueceu sua senha?" }).click();
        await page.waitForTimeout(350);
        await page.getByRole("button", { name: "Voltar para Entrar" }).click();
        await page.goto(`${url}?reason=session_expired`, { waitUntil: "networkidle" });
        await page.waitForTimeout(350);
        await page.getByLabel("E-mail", { exact: true }).fill("naoexiste@exemplo.test");
        await page.getByLabel("Senha", { exact: true }).fill("SenhaIncorreta");
        await page.getByRole("button", { name: "Entrar", exact: true }).click();
        await page.waitForSelector('[role="alert"]', { timeout: 8000 });
        await page.waitForTimeout(700);
      });
    }

    fs.writeFileSync(path.join(OUT_DIR, "axe-results.json"), JSON.stringify(axeResults, null, 2));
    fs.writeFileSync(path.join(OUT_DIR, "performance-report.json"), JSON.stringify({ perfResults, viewportMatrix }, null, 2));

    const critSum = axeResults.reduce((s, r) => s + r.criticalOrSerious, 0);
    const overflowSum = viewportMatrix.filter((v) => v.overflow === true).length;
    console.log(JSON.stringify({ ok: critSum === 0 && overflowSum === 0, critSum, overflowSum, perfResults }, null, 2));
    if (critSum > 0 || overflowSum > 0) process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    backofficeProc.kill("SIGTERM");
    playerProc.kill("SIGTERM");
    fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });
    for (const suf of ["", "-wal", "-shm"]) fs.rmSync(`${dbPath}${suf}`, { force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
