import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const DOCS_06D = resolve(process.cwd(), "../../docs/presentation-06d");
const BASELINE_05D = resolve(process.cwd(), "../../docs/presentation-05d/metrics-raw.json");
const SHOTS_DIR = resolve(DOCS_06D, "screenshots");
const DEMOS_DIR = resolve(DOCS_06D, "demos");
const FFMPEG_BIN = "/home/curto-circuito/.local/bin/ffmpeg";

const MODELS = [
  { id: "roulette_eu", expected: "19:RED (WIN_RED)" },
  { id: "slots_3x1", expected: "CHERRY|LEMON|CHERRY (DOUBLE_CHERRY)" },
  { id: "dice", expected: "6 (WIN_EXACT)" },
  { id: "coinflip", expected: "CARA (WIN_MATCH)" },
] as const;

function getMetric(metrics: Array<{ name: string; value: number }>, name: string): number {
  return metrics.find((m) => m.name === name)?.value ?? 0;
}

function sampleRafFps(page: import("@playwright/test").Page, ms = 950) {
  return page.evaluate((durMs) => new Promise<{ fps: number; frames: number }>((res) => {
    const times: number[] = [];
    const t0 = performance.now();
    function step(now: number) {
      times.push(now);
      if (now - t0 < durMs) requestAnimationFrame(step);
      else {
        const dt = (times[times.length - 1]! - times[0]!) / 1000;
        res({ frames: times.length, fps: dt > 0 ? Number(((times.length - 1) / dt).toFixed(1)) : 0 });
      }
    }
    requestAnimationFrame(step);
  }), ms);
}

test.describe("CORE_ZERO Mission 06D — Benchmark, Recuperação & GPU Física AMD", () => {
  test.beforeAll(() => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(DEMOS_DIR, { recursive: true });
  });

  test("benchmark comparativo 05D vs 06D, demos WebM/GIF e screenshots em benchmark-and-recovery", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "benchmark-and-recovery", "Executado apenas no projeto benchmark-and-recovery.");

    const baseline = JSON.parse(readFileSync(BASELINE_05D, "utf8")) as {
      models: Record<string, { fpsDuringPlay: number; loadTimeMs: number; heapAfterBytes: number }>;
      homeCatalog: { loadTimeMs: number; pixiChunkLoaded: boolean };
    };

    const report: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      viewportUnderTest: "390x844",
      methodology: "Medição rAF 950ms + CDP Performance.getMetrics limpa sem screencast concorrente; demos WebM/GIF gravadas em passagem de replay.",
      baseline05d: baseline,
      models: {},
    };

    const homeCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const homePage = await homeCtx.newPage();
    const homeJs: string[] = [];
    homePage.on("response", (res) => { if (res.url().includes(".js")) homeJs.push(res.url()); });
    const hStart = Date.now();
    await homePage.goto("/mobile-shell-preview", { waitUntil: "networkidle" });
    const homeLoadMs = Date.now() - hStart;
    const pixiOnHome = homeJs.some((u) => u.toLowerCase().includes("pixi"));
    expect(pixiOnHome).toBe(false);
    report.homeCatalog = { loadTimeMs: homeLoadMs, pixiChunkLoaded: pixiOnHome };
    await homeCtx.close();

    for (const m of MODELS) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      const stageJs: string[] = [];
      page.on("response", (res) => { if (res.url().includes(".js")) stageJs.push(res.url()); });
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Performance.enable");

      const loadStart = Date.now();
      await page.goto(`/mobile-shell-preview/stage/${m.id}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(260);
      const loadTimeMs = Date.now() - loadStart;
      const beforeM = (await cdp.send("Performance.getMetrics")).metrics;

      const stage = page.getByTestId("emerald-presentation-stage");
      await page.evaluate(() => window.scrollTo({ top: 120, behavior: "instant" as ScrollBehavior }));
      await page.waitForTimeout(80);
      const webglCanvasActive = (await page.locator('[data-testid$="-pixi-canvas"]').count()) > 0;

      // 1) Execução limpa (sem screencast concorrente) para FPS/Layout/Script/Renders
      const fpsPromise = sampleRafFps(page, 950);
      await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
      await page.waitForTimeout(450);
      await expect(stage).toHaveAttribute("data-visual-state", "PLAYING");
      const fpsSample = await fpsPromise;
      await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6000 });
      await page.waitForTimeout(120);
      await expect(page.getByTestId("presented-outcome-value")).toHaveText(m.expected);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-result.png`) });

      const playingRenderCount = await page.evaluate(() => window.__czPlayingRenderCount ?? 0);
      const afterM = (await cdp.send("Performance.getMetrics")).metrics;

      if (m.id === "roulette_eu") {
        expect(fpsSample.fps, "FPS da Roleta WebGL principal (>= 55)").toBeGreaterThanOrEqual(55);
      }

      // 2) Captura de vídeo WebM/GIF separada em passagem Replay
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
      await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6000 });
      await page.waitForTimeout(140);
      await cdp.send("Page.stopScreencast").catch(() => {});

      if (frameIdx > 0) {
        const pattern = resolve(tmpDir, "frame_%04d.png");
        execFileSync(FFMPEG_BIN, ["-y", "-framerate", "12", "-i", pattern, "-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p", "-b:v", "350k", resolve(DEMOS_DIR, `${m.id}-demo.webm`)]);
        execFileSync(FFMPEG_BIN, ["-y", "-framerate", "12", "-i", pattern, "-vf", "fps=12,scale=360:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse", resolve(DEMOS_DIR, `${m.id}-demo.gif`)]);
      }
      rmSync(tmpDir, { recursive: true, force: true });

      expect(playingRenderCount, `${m.id} React renders em PLAYING`).toBeLessThanOrEqual(4);
      await page.getByTestId("back-to-catalog-link").evaluate((el) => (el as HTMLAnchorElement).click());
      await expect(page).toHaveURL(/\/mobile-shell-preview$/);
      const activeAfterUnmount = await page.evaluate(() => window.__czActivePresentationResources ?? 0);
      expect(activeAfterUnmount).toBe(0);

      (report.models as Record<string, unknown>)[m.id] = {
        loadTimeMs,
        webglCanvasActive,
        fpsDuringPlay: fpsSample.fps,
        baseline05dFps: baseline.models[m.id]?.fpsDuringPlay ?? null,
        fpsDelta: Number((fpsSample.fps - (baseline.models[m.id]?.fpsDuringPlay ?? fpsSample.fps)).toFixed(1)),
        playingRenderCount,
        layoutCountDelta: getMetric(afterM, "LayoutCount") - getMetric(beforeM, "LayoutCount"),
        recalcStyleDelta: getMetric(afterM, "RecalcStyleCount") - getMetric(beforeM, "RecalcStyleCount"),
        scriptDurationDeltaMs: Number(((getMetric(afterM, "ScriptDuration") - getMetric(beforeM, "ScriptDuration")) * 1000).toFixed(2)),
        heapBeforeBytes: getMetric(beforeM, "JSHeapUsedSize"),
        heapAfterBytes: getMetric(afterM, "JSHeapUsedSize"),
        stageJsChunksCount: stageJs.length,
        recordedFrames: frameIdx,
        activeResourcesAfterUnmount: activeAfterUnmount,
      };
      await ctx.close();
    }

    // Medir SVG fallback da Roleta em contexto isolado (sem teardown previo de SwiftShader WebGL na mesma tab)
    const svgCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const svgPage = await svgCtx.newPage();
    await svgPage.goto("/mobile-shell-preview/stage/roulette_eu", { waitUntil: "networkidle" });
    await svgPage.evaluate(() => window.scrollTo({ top: 120, behavior: "instant" as ScrollBehavior }));
    await svgPage.getByTestId("toggle-fallback-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(svgPage.getByTestId("roulette-svg-stage")).toBeVisible();
    await svgPage.waitForTimeout(200);
    const svgFpsPromise = sampleRafFps(svgPage, 950);
    await svgPage.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(svgPage.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "PLAYING");
    const svgFps = await svgFpsPromise;
    await expect(svgPage.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6000 });
    const svgRenders = await svgPage.evaluate(() => window.__czPlayingRenderCount ?? 0);
    expect(svgFps.fps, "FPS da Roleta SVG otimizada > baseline 46.6").toBeGreaterThan(baseline.models.roulette_eu?.fpsDuringPlay ?? 46.6);
    report.rouletteSvgFallbackComparison = {
      baseline05dFps: baseline.models.roulette_eu?.fpsDuringPlay ?? 46.6,
      fpsDuringPlay: svgFps.fps,
      fpsDelta: Number((svgFps.fps - (baseline.models.roulette_eu?.fpsDuringPlay ?? 46.6)).toFixed(1)),
      playingRenderCount: svgRenders,
    };
    await svgCtx.close();

    writeFileSync(resolve(DOCS_06D, "perf-comparison-raw.json"), JSON.stringify(report, null, 2));
  });

  test("valida 10 cenarios de recuperacao, axe-core dark/light e capturas de viewport", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "benchmark-and-recovery", "Executado apenas no projeto benchmark-and-recovery.");

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const consoleErrors: string[] = [];
    page.on("pageerror", (e) => consoleErrors.push(e.message));
    await page.addInitScript(() => {
      (window as unknown as { __mockHidden?: boolean }).__mockHidden = false;
      Object.defineProperty(document, "hidden", { configurable: true, get: () => Boolean((window as unknown as { __mockHidden?: boolean }).__mockHidden) });
    });

    await page.goto("/mobile-shell-preview/stage/roulette_eu", { waitUntil: "networkidle" });
    const stage = page.getByTestId("emerald-presentation-stage");

    await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(stage).toHaveAttribute("data-visual-state", "PLAYING");
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(100);
    await page.screenshot({ path: resolve(SHOTS_DIR, "landscape-844x390.png") });
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(100);
    await page.screenshot({ path: resolve(SHOTS_DIR, "desktop-1024x768.png") });

    await page.evaluate(() => {
      (window as unknown as { __mockHidden?: boolean }).__mockHidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(stage).toHaveAttribute("data-visual-state", "PAUSED");
    await page.evaluate(() => {
      (window as unknown as { __mockHidden?: boolean }).__mockHidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(stage).toHaveAttribute("data-visual-state", "PLAYING");

    await page.getByTestId("cancel-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(stage).toHaveAttribute("data-visual-state", "CANCELLED");

    await page.getByTestId("panel-replay-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6000 });
    await expect(page.getByTestId("replay-counter-note")).toContainText("Replays nesta sessão: 1");
    await expect(page.getByTestId("presented-outcome-value")).toHaveText("19:RED (WIN_RED)");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("toggle-state-lab-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await page.getByTestId("simulate-webgl-loss-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("fallback-active-notice")).toContainText("perda de contexto WebGL");
    await page.screenshot({ path: resolve(SHOTS_DIR, "fallback-webgl-loss.png") });
    await page.getByTestId("simulate-asset-failure-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("fallback-active-notice")).toContainText("falha no carregamento de assets");

    for (const nextId of ["slots_3x1", "dice", "coinflip"] as const) {
      await page.getByTestId(`select-model-${nextId}`).evaluate((b) => (b as HTMLButtonElement).click());
    }
    await expect(page.getByTestId("coinflip-stage")).toBeVisible();

    await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await page.getByTestId("back-to-catalog-link").evaluate((el) => (el as HTMLAnchorElement).click());
    await expect(page).toHaveURL(/\/mobile-shell-preview$/);
    expect(await page.evaluate(() => window.__czActivePresentationResources ?? 0)).toBe(0);

    await page.goto("/mobile-shell-preview/stage/roulette_eu", { waitUntil: "networkidle" });
    for (const theme of ["dark", "light"] as const) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await page.waitForTimeout(240);
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(axe.violations, `Axe ${theme}`).toEqual([]);
      if (theme === "light") await page.screenshot({ path: resolve(SHOTS_DIR, "light-390x844.png") });
    }
    expect(consoleErrors).toEqual([]);
    await ctx.close();
  });

  test("valida WebGL 2.0 em GPU fisica AMD Radeon (gl-egl) e fallback de webglcontextlost", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "real-gpu-amd-webgl", "Executado apenas no projeto real-gpu-amd-webgl.");

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const gpuReport: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      workstationFlags: "--use-gl=angle --use-angle=gl-egl --enable-webgl --ignore-gpu-blocklist",
      mobilePhysicalDevice: "NOT_VALIDATED",
      models: {},
    };

    for (const m of [
      { id: "roulette_eu", canvasTestId: "roulette-pixi-canvas", expected: "19:RED (WIN_RED)" },
      { id: "slots_3x1", canvasTestId: "slots-pixi-canvas", expected: "CHERRY|LEMON|CHERRY (DOUBLE_CHERRY)" },
    ] as const) {
      await page.goto(`/mobile-shell-preview/stage/${m.id}`, { waitUntil: "networkidle" });
      await page.evaluate(() => window.scrollTo({ top: 120, behavior: "instant" as ScrollBehavior }));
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

      const fpsPromise = sampleRafFps(page, 900);
      await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
      const gpuSample = await fpsPromise;
      expect(gpuSample.fps, `${m.id} GPU FPS`).toBeGreaterThanOrEqual(55);
      await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6000 });
      await expect(page.getByTestId("presented-outcome-value")).toHaveText(m.expected);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-webgl-gpu.png`) });

      let contextLostRecovered = false;
      if (m.id === "roulette_eu") {
        await canvas.evaluate((el) => {
          el.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
        });
        await expect(page.getByTestId("fallback-active-notice")).toContainText("perda de contexto WebGL");
        await expect(page.getByTestId("roulette-svg-stage")).toBeVisible();
        await expect(page.getByTestId("presented-outcome-value")).toHaveText(m.expected);
        await page.screenshot({ path: resolve(SHOTS_DIR, "roulette_eu-webgl-context-lost-recovery.png") });
        contextLostRecovered = true;
      }
      (gpuReport.models as Record<string, unknown>)[m.id] = { webglRenderer: renderer, gpuFps: gpuSample.fps, contextLostRecovered };
    }

    writeFileSync(resolve(DOCS_06D, "real-gpu-validation-raw.json"), JSON.stringify(gpuReport, null, 2));
    await ctx.close();
  });
});
