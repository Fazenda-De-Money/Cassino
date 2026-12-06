import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const DOCS_07D = resolve(process.cwd(), "../../docs/presentation-07d");
const SHOTS_DIR = resolve(DOCS_07D, "screenshots");
const DEMOS_DIR = resolve(DOCS_07D, "demos");
const FFMPEG_BIN = "/home/curto-circuito/.local/bin/ffmpeg";

const MODELS = [
  { id: "roulette_eu", expected: "19:RED (WIN_RED)" },
  { id: "slots_3x1", expected: "CHERRY|LEMON|CHERRY (DOUBLE_CHERRY)" },
  { id: "dice", expected: "6 (WIN_EXACT)" },
  { id: "coinflip", expected: "CARA (WIN_MATCH)" },
] as const;

const VIEWPORTS_9 = [
  { width: 320, height: 568, shot: null },
  { width: 360, height: 800, shot: null },
  { width: 390, height: 844, shot: null },
  { width: 430, height: 932, shot: null },
  { width: 768, height: 1024, shot: "tablet-768x1024.png" },
  { width: 844, height: 390, shot: "landscape-844x390.png" },
  { width: 1024, height: 768, shot: null },
  { width: 1440, height: 900, shot: "desktop-1440x900.png" },
  { width: 1920, height: 1080, shot: "desktop-1920x1080.png" },
] as const;

const getMetric = (metrics: Array<{ name: string; value: number }>, name: string) =>
  metrics.find((m) => m.name === name)?.value ?? 0;

function sampleRafStats(page: Page, ms = 950) {
  return page.evaluate((durMs) => new Promise<{ fps: number; frames: number; avgFrameTimeMs: number; p95FrameTimeMs: number }>((res) => {
    const times: number[] = [];
    const t0 = performance.now();
    function step(now: number) {
      times.push(now);
      if (now - t0 < durMs) requestAnimationFrame(step);
      else {
        const deltas: number[] = [];
        for (let i = 1; i < times.length; i += 1) deltas.push(times[i]! - times[i - 1]!);
        deltas.sort((a, b) => a - b);
        const totalSec = deltas.reduce((s, d) => s + d, 0) / 1000;
        const avg = deltas.length ? (deltas.reduce((s, d) => s + d, 0) / deltas.length) : 0;
        const p95 = deltas.length ? deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.95))]! : 0;
        res({
          frames: times.length,
          fps: totalSec > 0 ? Number((deltas.length / totalSec).toFixed(1)) : 0,
          avgFrameTimeMs: Number(avg.toFixed(2)),
          p95FrameTimeMs: Number(p95.toFixed(2)),
        });
      }
    }
    requestAnimationFrame(step);
  }), ms);
}

async function attachCspGuards(ctx: BrowserContext, page: Page) {
  const pageErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await ctx.addInitScript(() => {
    const w = window as unknown as { __czCspViolations?: string[] };
    w.__czCspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      w.__czCspViolations?.push(`${e.violatedDirective}:${e.blockedURI}`);
    });
  });
  return {
    getPageErrors: () => pageErrors,
    getCspViolations: () => page.evaluate(() => (window as unknown as { __czCspViolations?: string[] }).__czCspViolations ?? []),
  };
}

test.describe("CORE_ZERO Mission 07D — 9 Viewports, CSP Runtime, Visual Bundle & AMD GPU", () => {
  test.beforeAll(() => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(DEMOS_DIR, { recursive: true });
  });

  test("visual bundle, WebM/GIF, CSP runtime e comparativo GPU vs Software vs SVG", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "software-and-responsive");

    const report: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      viewportUnderTest: "390x844",
      mobilePhysicalDevice: "NOT_VALIDATED",
      models: {},
      svgFallback: {},
    };

    const homeCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const homePage = await homeCtx.newPage();
    const homeJs: string[] = [];
    homePage.on("response", (r) => { if (r.url().includes(".js")) homeJs.push(r.url()); });
    const hStart = Date.now();
    await homePage.goto("/mobile-shell-preview", { waitUntil: "networkidle" });
    report.homeCatalog = {
      loadTimeMs: Date.now() - hStart,
      pixiChunkLoaded: homeJs.some((u) => u.toLowerCase().includes("pixi")),
    };
    expect((report.homeCatalog as { pixiChunkLoaded: boolean }).pixiChunkLoaded).toBe(false);
    await homeCtx.close();

    for (const m of MODELS) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      const guards = await attachCspGuards(ctx, page);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Performance.enable");

      const loadStart = Date.now();
      const res = await page.goto(`/mobile-shell-preview/stage/${m.id}`, { waitUntil: "networkidle" });
      const cspHeader = res?.headers()["content-security-policy"] ?? "";
      expect(cspHeader).toContain("default-src 'self'");
      expect(cspHeader).not.toContain("'unsafe-eval'");
      await page.waitForTimeout(240);
      const loadTimeMs = Date.now() - loadStart;
      const beforeM = (await cdp.send("Performance.getMetrics")).metrics;

      const stage = page.getByTestId("emerald-presentation-stage");
      await page.evaluate(() => window.scrollTo({ top: 100, behavior: "instant" as ScrollBehavior }));
      await page.waitForTimeout(80);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-initial.png`) });

      const fpsPromise = sampleRafStats(page, 950);
      await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
      await expect(stage).toHaveAttribute("data-visual-state", "PLAYING");
      const fpsStats = await fpsPromise;
      await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
      await page.waitForTimeout(100);
      await expect(page.getByTestId("presented-outcome-value")).toHaveText(m.expected);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-result.png`) });

      const playingRenderCount = await page.evaluate(() => window.__czPlayingRenderCount ?? 0);
      const afterM = (await cdp.send("Performance.getMetrics")).metrics;
      expect(playingRenderCount).toBeLessThanOrEqual(4);
      if (m.id === "roulette_eu" || m.id === "slots_3x1") {
        expect(fpsStats.fps).toBeGreaterThanOrEqual(55);
      }

      // Passagem separada de replay para capturar -playing.png + WebM/GIF sem contaminar rAF
      const tmpDir = resolve(DEMOS_DIR, `_tmp_${m.id}`);
      rmSync(tmpDir, { recursive: true, force: true });
      mkdirSync(tmpDir, { recursive: true });
      let frameIdx = 0;
      cdp.on("Page.screencastFrame", (evt) => {
        writeFileSync(resolve(tmpDir, `frame_${String(frameIdx++).padStart(4, "0")}.png`), Buffer.from(evt.data, "base64"));
        void cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", { format: "png", maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });
      await page.getByTestId("panel-replay-btn").evaluate((b) => (b as HTMLButtonElement).click());
      await page.waitForTimeout(450);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-playing.png`) });
      await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
      await page.waitForTimeout(120);
      await cdp.send("Page.stopScreencast").catch(() => {});

      if (frameIdx > 0) {
        const pattern = resolve(tmpDir, "frame_%04d.png");
        execFileSync(FFMPEG_BIN, ["-y", "-framerate", "12", "-i", pattern, "-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p", "-b:v", "360k", resolve(DEMOS_DIR, `${m.id}-demo.webm`)]);
        execFileSync(FFMPEG_BIN, ["-y", "-framerate", "12", "-i", pattern, "-vf", "fps=12,scale=360:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse", resolve(DEMOS_DIR, `${m.id}-demo.gif`)]);
      }
      rmSync(tmpDir, { recursive: true, force: true });

      // Reduced motion + Mobile 360x800
      await page.getByTestId("toggle-reduced-motion-btn").evaluate((b) => (b as HTMLButtonElement).click());
      await expect(stage).toHaveAttribute("data-reduced-motion", "true");
      await page.getByTestId("panel-replay-btn").evaluate((b) => (b as HTMLButtonElement).click());
      await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 3000 });
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-reduced-motion.png`) });

      await page.setViewportSize({ width: 360, height: 800 });
      await page.waitForTimeout(120);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-mobile-360x800.png`) });

      expect(await guards.getCspViolations()).toEqual([]);
      expect(guards.getPageErrors()).toEqual([]);

      await page.getByTestId("back-to-catalog-link").evaluate((el) => (el as HTMLAnchorElement).click());
      await expect(page).toHaveURL(/\/mobile-shell-preview$/);
      const activeAfterUnmount = await page.evaluate(() => window.__czActivePresentationResources ?? 0);
      expect(activeAfterUnmount).toBe(0);

      (report.models as Record<string, unknown>)[m.id] = {
        loadTimeMs,
        ...fpsStats,
        playingRenderCount,
        layoutCountDelta: getMetric(afterM, "LayoutCount") - getMetric(beforeM, "LayoutCount"),
        scriptDurationDeltaMs: Number(((getMetric(afterM, "ScriptDuration") - getMetric(beforeM, "ScriptDuration")) * 1000).toFixed(2)),
        heapBeforeBytes: getMetric(beforeM, "JSHeapUsedSize"),
        heapAfterBytes: getMetric(afterM, "JSHeapUsedSize"),
        recordedFrames: frameIdx,
        activeResourcesAfterUnmount: activeAfterUnmount,
      };
      await ctx.close();
    }

    for (const m of [
      { id: "roulette_eu", svgId: "roulette-svg-stage" },
      { id: "slots_3x1", svgId: "slots-svg-stage" },
    ] as const) {
      const sCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const sPage = await sCtx.newPage();
      await sPage.goto(`/mobile-shell-preview/stage/${m.id}`, { waitUntil: "networkidle" });
      await sPage.getByTestId("toggle-fallback-btn").evaluate((b) => (b as HTMLButtonElement).click());
      await expect(sPage.getByTestId(m.svgId)).toBeVisible();
      await sPage.waitForTimeout(160);
      const sStatsPromise = sampleRafStats(sPage, 950);
      await sPage.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
      const sStats = await sStatsPromise;
      await expect(sPage.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
      const renders = await sPage.evaluate(() => window.__czPlayingRenderCount ?? 0);
      (report.svgFallback as Record<string, unknown>)[m.id] = { ...sStats, playingRenderCount: renders };
      await sCtx.close();
    }

    writeFileSync(resolve(DOCS_07D, "perf-gpu-comparison-07d.json"), JSON.stringify(report, null, 2));
  });

  test("valida 9 viewports, teclado, zoom e axe-core AA dark/light", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "software-and-responsive");

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const guards = await attachCspGuards(ctx, page);
    await page.goto("/mobile-shell-preview/stage/roulette_eu", { waitUntil: "networkidle" });

    const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute("content");
    expect(viewportMeta).toBeTruthy();
    expect(viewportMeta!).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?(\D|$)/i);

    for (const vp of VIEWPORTS_9) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);
      const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflowPx, `Overflow horizontal em ${vp.width}x${vp.height}`).toBeLessThanOrEqual(0);

      for (const tid of ["start-demo-btn", "panel-replay-btn", "toggle-reduced-motion-btn", "toggle-fallback-btn", "restore-params-btn"]) {
        const box = await page.getByTestId(tid).boundingBox();
        expect(box, `${tid} visível em ${vp.width}x${vp.height}`).not.toBeNull();
        expect(box!.height, `${tid} height >= 44px em ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(44);
      }
      if (vp.shot) await page.screenshot({ path: resolve(SHOTS_DIR, vp.shot) });
    }

    // Teclado + portrait/landscape outcome visível
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("start-demo-btn").focus();
    await page.keyboard.press("Enter");
    const stage = page.getByTestId("emerald-presentation-stage");
    await expect(stage).toHaveAttribute("data-visual-state", "PLAYING");
    await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
    await expect(page.getByTestId("presented-outcome-value")).toBeVisible();

    for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }] as const) {
      await page.setViewportSize(vp);
      for (const theme of ["dark", "light"] as const) {
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        await page.waitForTimeout(240);
        const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        expect(axe.violations, `Axe ${theme} ${vp.width}x${vp.height}`).toEqual([]);
        if (theme === "light" && vp.width === 390) {
          await page.screenshot({ path: resolve(SHOTS_DIR, "light-390x844.png") });
        }
      }
    }

    expect(await guards.getCspViolations()).toEqual([]);
    expect(guards.getPageErrors()).toEqual([]);
    await ctx.close();
  });

  test("valida WebGL 2.0 real em GPU fisica AMD Radeon, CSP e fallback webglcontextlost", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "real-gpu-amd-webgl");

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const guards = await attachCspGuards(ctx, page);
    const gpuReport: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      workstationFlags: "--use-gl=angle --use-angle=gl-egl --enable-webgl --ignore-gpu-blocklist",
      mobilePhysicalDevice: "NOT_VALIDATED",
      models: {},
    };

    for (const m of [
      { id: "roulette_eu", canvasTestId: "roulette-pixi-canvas", svgTestId: "roulette-svg-stage", expected: "19:RED (WIN_RED)" },
      { id: "slots_3x1", canvasTestId: "slots-pixi-canvas", svgTestId: "slots-svg-stage", expected: "CHERRY|LEMON|CHERRY (DOUBLE_CHERRY)" },
    ] as const) {
      await page.goto(`/mobile-shell-preview/stage/${m.id}`, { waitUntil: "networkidle" });
      await page.evaluate(() => window.scrollTo({ top: 100, behavior: "instant" as ScrollBehavior }));
      const canvas = page.getByTestId(m.canvasTestId);
      await expect(canvas).toBeVisible({ timeout: 10000 });
      expect(await canvas.getAttribute("data-webgl-renderer")).toBeNull();
      const renderer = await canvas.evaluate((el) => {
        const c = el as HTMLCanvasElement;
        const gl = c.getContext("webgl2") ?? c.getContext("webgl");
        const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
        return gl ? String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : "";
      });
      expect(renderer).toBeTruthy();
      expect(renderer).toMatch(/AMD|Radeon/i);
      expect(renderer).not.toMatch(/SwiftShader/i);

      const gpuPromise = sampleRafStats(page, 950);
      await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
      const gpuStats = await gpuPromise;
      expect(gpuStats.fps, `${m.id} GPU AMD FPS`).toBeGreaterThanOrEqual(55);
      await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
      await expect(page.getByTestId("presented-outcome-value")).toHaveText(m.expected);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-webgl-amd-gpu.png`) });

      let contextLostRecovered = false;
      if (m.id === "roulette_eu") {
        await canvas.evaluate((el) => { el.dispatchEvent(new Event("webglcontextlost", { cancelable: true })); });
        await expect(page.getByTestId("fallback-active-notice")).toContainText("perda de contexto WebGL");
        await expect(page.getByTestId(m.svgTestId)).toBeVisible();
        await expect(page.getByTestId("presented-outcome-value")).toHaveText(m.expected);
        await page.screenshot({ path: resolve(SHOTS_DIR, "roulette_eu-webgl-context-lost.png") });
        contextLostRecovered = true;
      }

      const modelCsp = await guards.getCspViolations();
      expect(modelCsp).toEqual([]);
      (gpuReport.models as Record<string, unknown>)[m.id] = {
        webglRenderer: renderer,
        ...gpuStats,
        contextLostRecovered,
        cspViolations: modelCsp.length,
      };
    }

    expect(guards.getPageErrors()).toEqual([]);
    gpuReport.cspViolations = 0;
    writeFileSync(resolve(DOCS_07D, "real-gpu-amd-07d.json"), JSON.stringify(gpuReport, null, 2));
    await ctx.close();
  });
});
