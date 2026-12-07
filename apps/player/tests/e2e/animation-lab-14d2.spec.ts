import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../../../..");
const DOCS_DIR = resolve(REPO_ROOT, "research/animation-lab-14d2");
const SHOTS_DIR = resolve(DOCS_DIR, "screenshots");
const RECS_DIR = resolve(DOCS_DIR, "recordings");
const KEYS_DIR = resolve(DOCS_DIR, "keyframes");
const FFMPEG_BIN = existsSync("/home/curto-circuito/.local/bin/ffmpeg") ? "/home/curto-circuito/.local/bin/ffmpeg" : "ffmpeg";
const FFPROBE_BIN = existsSync("/home/curto-circuito/.local/bin/ffprobe") ? "/home/curto-circuito/.local/bin/ffprobe" : "ffprobe";

async function recordSegment(
  ctx: BrowserContext,
  page: Page,
  name: string,
  action: () => Promise<void>,
): Promise<{ frames: number; probe: unknown }> {
  const tmpDir = resolve(RECS_DIR, `_tmp_${name}`);
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  let idx = 0;
  cdp.on("Page.screencastFrame", (evt) => {
    writeFileSync(resolve(tmpDir, `f_${String(idx++).padStart(4, "0")}.png`), Buffer.from(evt.data, "base64"));
    void cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "png", maxWidth: 460, maxHeight: 820, everyNthFrame: 1 });
  await action();
  await cdp.send("Page.stopScreencast").catch(() => {});
  await cdp.detach().catch(() => {});

  const webmOut = resolve(RECS_DIR, `${name}.webm`);
  let probe: unknown = null;
  if (idx > 0) {
    execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-framerate", "14", "-i", resolve(tmpDir, "f_%04d.png"), "-c:v", "libvpx-vp9", "-b:v", "420k", "-pix_fmt", "yuv420p", webmOut]);
    probe = JSON.parse(execFileSync(FFPROBE_BIN, ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", webmOut], { encoding: "utf8" }));

    const files = readdirSync(tmpDir).filter((f) => f.endsWith(".png")).sort();
    const kTmp = resolve(RECS_DIR, `_k_${name}`);
    rmSync(kTmp, { recursive: true, force: true });
    mkdirSync(kTmp, { recursive: true });
    for (let i = 0; i < 5; i++) {
      const pick = files[Math.min(files.length - 1, Math.floor((i * (files.length - 1)) / 4))];
      copyFileSync(resolve(tmpDir, pick!), resolve(kTmp, `k_${String(i + 1).padStart(2, "0")}.png`));
    }
    execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-i", resolve(kTmp, "k_%02d.png"), "-vf", "scale=220:-1,tile=5x1:padding=6:color=#0c120f", resolve(KEYS_DIR, `keyframes-${name}.png`)]);
    rmSync(kTmp, { recursive: true, force: true });
  }
  rmSync(tmpDir, { recursive: true, force: true });
  return { frames: idx, probe };
}

test.describe("Mission 14D.2 Animation Lab Multi-Video A-H, Frame Step & QA", () => {
  test("valida mobile+desktop, frame-by-frame, 0 overflow/a11y/CSP e grava 8 videos A-H", async ({ browser }) => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(RECS_DIR, { recursive: true });
    mkdirSync(KEYS_DIR, { recursive: true });

    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mCtx.newPage();
    await mPage.goto("/mobile-shell-preview/animation-lab-14d2", { waitUntil: "networkidle" });
    await expect(mPage.getByTestId("animation-lab-pixi-canvas")).toBeVisible({ timeout: 12000 });
    const mOv = await mPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(mOv).toBeLessThanOrEqual(0);
    await mPage.screenshot({ path: resolve(SHOTS_DIR, "anim-lab-390x844.png") });
    const axeMobile = await new AxeBuilder({ page: mPage }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeMobile.violations).toEqual([]);
    await mCtx.close();

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const consoleErrs: string[] = [];
    page.on("pageerror", (e) => consoleErrs.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400 && !r.url().endsWith("/favicon.ico")) consoleErrs.push(`HTTP ${r.status()} ${r.url()}`);
    });
    await page.addInitScript(() => {
      const w = window as unknown as { __csp?: string[] };
      w.__csp = [];
      document.addEventListener("securitypolicyviolation", (e) => w.__csp?.push(e.violatedDirective));
    });

    await page.goto("/mobile-shell-preview/animation-lab-14d2", { waitUntil: "networkidle" });
    await expect(page.getByTestId("animation-lab-pixi-canvas")).toBeVisible({ timeout: 12000 });
    const dOv = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(dOv).toBeLessThanOrEqual(0);
    await page.waitForTimeout(350);
    await page.screenshot({ path: resolve(SHOTS_DIR, "anim-lab-1440x900.png") });

    await page.getByTestId("state-btn-CHARACTER_TRANSFORMATION").click();
    await page.getByTestId("anim-play-toggle").click();
    for (let i = 0; i < 6; i++) await page.getByTestId("anim-next-frame").click();
    const pausedReadout = await page.getByTestId("anim-frame-readout").innerText();
    await page.getByTestId("anim-prev-frame").click();
    const backReadout = await page.getByTestId("anim-frame-readout").innerText();
    expect(backReadout).not.toBe(pausedReadout);
    await page.getByTestId("anim-reset-btn").click();
    await page.waitForTimeout(250);

    const recordings: Record<string, unknown> = {};
    recordings["A-character-idle"] = await recordSegment(ctx, page, "A-character-idle", async () => {
      await page.getByTestId("state-btn-CHARACTER_IDLE").click();
      await page.waitForTimeout(1600);
    });
    recordings["B-body-movement"] = await recordSegment(ctx, page, "B-body-movement", async () => {
      await page.getByTestId("state-btn-CHARACTER_LOOK").click();
      await page.waitForTimeout(1100);
      await page.getByTestId("state-btn-CHARACTER_GESTURE").click();
      await page.waitForTimeout(1100);
      await page.getByTestId("state-btn-CHARACTER_BLINK").click();
      await page.waitForTimeout(900);
    });
    recordings["C-material-transformation"] = await recordSegment(ctx, page, "C-material-transformation", async () => {
      await page.getByTestId("state-btn-CHARACTER_TRANSFORMATION").click();
      await page.waitForTimeout(2600);
      await page.screenshot({ path: resolve(SHOTS_DIR, "anim-lab-1440x900-gold.png") });
    });
    recordings["D-lighting-transition"] = await recordSegment(ctx, page, "D-lighting-transition", async () => {
      await page.getByTestId("lighting-btn-golden_forge").click();
      await page.waitForTimeout(900);
      await page.getByTestId("lighting-btn-twilight_mist").click();
      await page.waitForTimeout(900);
      await page.getByTestId("lighting-btn-sanctuary_emerald").click();
      await page.waitForTimeout(700);
    });
    recordings["E-environment-effects"] = await recordSegment(ctx, page, "E-environment-effects", async () => {
      await page.getByTestId("state-btn-CHARACTER_BREATHING").click();
      await page.waitForTimeout(1100);
      await page.getByTestId("env-flag-fabricMotion").click();
      await page.waitForTimeout(550);
      await page.getByTestId("env-flag-fabricMotion").click();
      await page.waitForTimeout(900);
    });
    recordings["F-result-overlay"] = await recordSegment(ctx, page, "F-result-overlay", async () => {
      await page.getByTestId("overlay-preset-high").click();
      await page.getByTestId("open-neutral-overlay-btn").click();
      await expect(page.getByTestId("neutral-result-overlay-14d2")).toBeVisible();
      await page.waitForTimeout(1000);
      await page.screenshot({ path: resolve(SHOTS_DIR, "anim-lab-1440x900-overlay.png") });
      await page.getByTestId("neutral-overlay-confirm-btn").click();
      await page.waitForTimeout(350);
    });
    recordings["G-numeric-animation"] = await recordSegment(ctx, page, "G-numeric-animation", async () => {
      await page.getByTestId("numeric-preset-1875050").click();
      await page.waitForTimeout(900);
      await page.getByTestId("numeric-preset-2500").click();
      await page.waitForTimeout(900);
    });
    await page.getByTestId("state-btn-CHARACTER_TRANSFORMATION").click();
    await page.waitForTimeout(2400);
    recordings["H-return-to-initial"] = await recordSegment(ctx, page, "H-return-to-initial", async () => {
      await page.getByTestId("state-btn-CHARACTER_RETURN").click();
      await page.waitForTimeout(2100);
    });

    const axeDesk = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeDesk.violations).toEqual([]);
    const csp = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
    expect(csp).toEqual([]);
    expect(consoleErrs).toEqual([]);

    const metrics = await page.evaluate(() => (window as unknown as { __animationLabMetrics?: unknown }).__animationLabMetrics);
    writeFileSync(resolve(DOCS_DIR, "metrics-animation-lab-14d2.json"), JSON.stringify({
      capturedAtIso: new Date().toISOString(),
      overflowMobile: mOv,
      overflowDesktop: dOv,
      axeMobileViolations: axeMobile.violations.length,
      axeDesktopViolations: axeDesk.violations.length,
      cspViolations: csp.length,
      consoleErrors: consoleErrs.length,
      runtimeMetrics: metrics,
      recordings,
    }, null, 2));
    await ctx.close();
  });
});
