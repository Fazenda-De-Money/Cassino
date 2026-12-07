import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../../../..");
const DOCS_DIR = resolve(REPO_ROOT, "docs/graphics-10d");
const SHOTS_DIR = resolve(DOCS_DIR, "screenshots/after");
const DEMOS_DIR = resolve(DOCS_DIR, "demos");
const FFMPEG_BIN = existsSync("/home/curto-circuito/.local/bin/ffmpeg") ? "/home/curto-circuito/.local/bin/ffmpeg" : "ffmpeg";

const VIEWPORTS_8 = [
  { width: 320, height: 568 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 844, height: 390 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
] as const;

const MODELS = [
  { id: "roulette_eu", expected: "19:RED (WIN_RED)", webgl: true, canvasTestId: "roulette-pixi-canvas", svgTestId: "roulette-svg-stage" },
  { id: "slots_3x1", expected: "CHERRY|LEMON|CHERRY (DOUBLE_CHERRY)", webgl: true, canvasTestId: "slots-pixi-canvas", svgTestId: "slots-svg-stage" },
  { id: "dice", expected: "6 (WIN_EXACT)", webgl: false, canvasTestId: null, svgTestId: "dice-text-fallback" },
  { id: "coinflip", expected: "CARA (WIN_MATCH)", webgl: false, canvasTestId: null, svgTestId: "coinflip-text-fallback" },
] as const;

async function injectProfiler(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__glTrace = [];
    w.__glDrawTotal = 0;
    w.__glCurFrame = 0;
    w.__glPerFrame = [];
    w.__glTexUploads = 0;
    w.__glTexCreated = 0;
    w.__glBuffers = 0;
    w.__glPrograms = 0;
    const orig = HTMLCanvasElement.prototype.getContext as unknown as (this: HTMLCanvasElement, ...a: unknown[]) => RenderingContext | null;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, attrs?: unknown) {
      const gl = orig.apply(this, [type, attrs]);
      if (type === "webgl2" || type === "webgl") {
        (w.__glTrace as Array<unknown>).push({ type, w: this.width, h: this.height });
        if (gl && !(gl as unknown as { __cz10d?: boolean }).__cz10d) {
          (gl as unknown as { __cz10d?: boolean }).__cz10d = true;
          const wrap = (k: string, cb: () => void) => {
            const g = gl as unknown as Record<string, (...args: unknown[]) => unknown>;
            if (typeof g[k] !== "function") return;
            const fn = g[k];
            g[k] = function (...a: unknown[]) {
              cb();
              return fn.apply(gl, a);
            };
          };
          wrap("drawArrays", () => { w.__glDrawTotal = Number(w.__glDrawTotal) + 1; w.__glCurFrame = Number(w.__glCurFrame) + 1; });
          wrap("drawElements", () => { w.__glDrawTotal = Number(w.__glDrawTotal) + 1; w.__glCurFrame = Number(w.__glCurFrame) + 1; });
          wrap("createTexture", () => { w.__glTexCreated = Number(w.__glTexCreated) + 1; });
          wrap("texImage2D", () => { w.__glTexUploads = Number(w.__glTexUploads) + 1; });
          wrap("texSubImage2D", () => { w.__glTexUploads = Number(w.__glTexUploads) + 1; });
          wrap("createBuffer", () => { w.__glBuffers = Number(w.__glBuffers) + 1; });
          wrap("createProgram", () => { w.__glPrograms = Number(w.__glPrograms) + 1; });
          const tick = () => {
            if (Number(w.__glCurFrame) > 0) {
              (w.__glPerFrame as number[]).push(Number(w.__glCurFrame));
              w.__glCurFrame = 0;
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      }
      return gl;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
}

async function sampleRaf(page: Page, ms = 900) {
  return page.evaluate((d) => new Promise<{ frames: number; fps: number; avgMs: number; p95Ms: number }>((res) => {
    const ts: number[] = [];
    const s = performance.now();
    const step = (n: number) => {
      ts.push(n);
      if (n - s >= d) {
        const dt = ts.slice(1).map((t, i) => t - ts[i]!).sort((a, b) => a - b);
        const avg = dt.reduce((a, b) => a + b, 0) / Math.max(1, dt.length);
        res({ frames: dt.length, fps: +(1000 / avg).toFixed(1), avgMs: +avg.toFixed(2), p95Ms: +(dt[Math.floor(dt.length * 0.95)] ?? 0).toFixed(2) });
      } else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), ms);
}

async function attachCspGuards(ctx: BrowserContext, page: Page) {
  const cspViolations: string[] = [];
  const pageErrors: string[] = [];
  await ctx.route("**/*", async (route) => {
    const reqUrl = route.request().url();
    if (/^https?:\/\//.test(reqUrl) && !reqUrl.startsWith("http://127.0.0.1:3304")) {
      cspViolations.push(`external_blocked:${reqUrl}`);
      await route.abort();
      return;
    }
    await route.continue();
  });
  await page.addInitScript(() => {
    (window as unknown as { __cz10dCsp?: string[] }).__cz10dCsp = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __cz10dCsp: string[] }).__cz10dCsp.push(`${e.violatedDirective}:${e.blockedURI}`);
    });
  });
  page.on("pageerror", (e) => pageErrors.push(e.message));
  return {
    getCsp: async () => [...cspViolations, ...(await page.evaluate(() => (window as unknown as { __cz10dCsp?: string[] }).__cz10dCsp ?? []))],
    getErrors: () => pageErrors,
  };
}

test.describe("Mission 10D — Graphics 2A+2B QA, WebGL2 Telemetry & Visuals", () => {
  test("audita WebGL2, render-on-demand, replay anti-spoiler, 8 viewports, a11y e evidencia visual", async ({ browser }, info) => {
    test.skip(info.project.name !== "software-and-responsive");
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(DEMOS_DIR, { recursive: true });

    const report: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      limitations: { PLAYWRIGHT_WEBKIT: "UNAVAILABLE_OFFLINE", MOBILE_PHYSICAL_DEVICE: "NOT_VALIDATED" },
      viewports: [],
      modelsSwiftShader: {},
      modelGpuAmd: {},
    };

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await injectProfiler(page);
    const guards = await attachCspGuards(ctx, page);

    for (const m of MODELS) {
      await page.goto(`/mobile-shell-preview/stage/${m.id}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(350);
      if (m.webgl && m.canvasTestId) {
        const c = page.getByTestId(m.canvasTestId);
        await expect(c).toBeVisible();
        expect(await c.getAttribute("data-webgl-renderer")).toBeNull();
      }
      await page.evaluate(() => window.scrollTo({ top: 100, behavior: "instant" as ScrollBehavior }));
      await page.waitForTimeout(80);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-initial.png`) });

      // Idle draw calls MUST be 0 (render-on-demand!)
      const drawsBeforeIdle = await page.evaluate(() => Number((window as unknown as Record<string, unknown>).__glDrawTotal));
      await page.waitForTimeout(600);
      const idleDraws600ms = await page.evaluate((b) => Number((window as unknown as Record<string, unknown>).__glDrawTotal) - b, drawsBeforeIdle);
      expect(idleDraws600ms, `${m.id} idle draws`).toBe(0);

      const stage = page.getByTestId("emerald-presentation-stage");
      const rafP = sampleRaf(page, 950);
      await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
      await expect(stage).toHaveAttribute("data-visual-state", "PLAYING");
      const raf = await rafP;
      await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
      await expect(page.getByTestId("presented-outcome-value")).toHaveText(m.expected);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-result.png`) });

      // Completed idle draws MUST also be 0
      const compBefore = await page.evaluate(() => Number((window as unknown as Record<string, unknown>).__glDrawTotal));
      await page.waitForTimeout(450);
      const completedIdleDraws = await page.evaluate((b) => Number((window as unknown as Record<string, unknown>).__glDrawTotal) - b, compBefore);
      expect(completedIdleDraws, `${m.id} completed idle draws`).toBe(0);

      // Replay anti-spoiler + capture playing + WebM/GIF
      const cdp = await ctx.newCDPSession(page);
      const tmpFrames = resolve(DEMOS_DIR, `_tmp_${m.id}`);
      rmSync(tmpFrames, { recursive: true, force: true });
      mkdirSync(tmpFrames, { recursive: true });
      let fIdx = 0;
      cdp.on("Page.screencastFrame", (evt) => {
        writeFileSync(resolve(tmpFrames, `frame_${String(fIdx++).padStart(4, "0")}.png`), Buffer.from(evt.data, "base64"));
        void cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", { format: "png", maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });
      await page.getByTestId("panel-replay-btn").evaluate((b) => (b as HTMLButtonElement).click());
      await expect(stage).toHaveAttribute("data-visual-state", "PLAYING");
      const duringReplayText = await page.getByTestId("presented-outcome-value").textContent();
      expect(duringReplayText, `${m.id} replay anti-spoiler`).not.toContain(m.expected);
      await page.waitForTimeout(420);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-playing.png`) });
      await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
      await cdp.send("Page.stopScreencast").catch(() => {});
      await cdp.detach().catch(() => {});
      if (fIdx > 0) {
        execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-framerate", "12", "-i", resolve(tmpFrames, "frame_%04d.png"), "-c:v", "libvpx-vp9", "-b:v", "340k", "-pix_fmt", "yuv420p", resolve(DEMOS_DIR, `${m.id}-demo.webm`)]);
        execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-framerate", "12", "-i", resolve(tmpFrames, "frame_%04d.png"), "-vf", "fps=12,scale=360:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse", resolve(DEMOS_DIR, `${m.id}-demo.gif`)]);
      }
      rmSync(tmpFrames, { recursive: true, force: true });

      const glTelemetry = await page.evaluate(() => {
        const w = window as unknown as Record<string, unknown>;
        const pf = w.__glPerFrame as number[];
        return {
          cumulativeContexts: (w.__glTrace as unknown[]).length,
          drawCallsTotal: Number(w.__glDrawTotal),
          avgDrawsPerFrame: pf.length ? +(pf.reduce((a, b) => a + b, 0) / pf.length).toFixed(1) : 0,
          maxDrawsPerFrame: pf.length ? Math.max(...pf) : 0,
          texturesCreated: Number(w.__glTexCreated),
          texUploads: Number(w.__glTexUploads),
          buffersCreated: Number(w.__glBuffers),
          programsCreated: Number(w.__glPrograms),
        };
      });

      // Desktop 1440x900 & Fallback screenshots + restore 390x844
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(160);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-desktop-1440x900.png`) });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByTestId("toggle-fallback-btn").evaluate((b) => (b as HTMLButtonElement).click());
      await expect(page.getByTestId(m.svgTestId)).toBeVisible();
      await page.screenshot({ path: resolve(SHOTS_DIR, `${m.id}-fallback.png`) });

      (report.modelsSwiftShader as Record<string, unknown>)[m.id] = { raf, idleDraws600ms, completedIdleDraws, ...glTelemetry };
    }

    // Check 8 viewports overflow, cancel, reduced motion, tab suspension, asset error, model switch, axe-core AA
    await page.goto("/mobile-shell-preview/stage/roulette_eu", { waitUntil: "networkidle" });
    const vps: Array<{ viewport: string; overflowPx: number }> = [];
    for (const vp of VIEWPORTS_8) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(100);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ov, `Overflow em ${vp.width}x${vp.height}`).toBeLessThanOrEqual(0);
      vps.push({ viewport: `${vp.width}x${vp.height}`, overflowPx: ov });
    }
    report.viewports = vps;
    await page.setViewportSize({ width: 390, height: 844 });

    // Cancel + Reduced Motion + Tab suspension
    await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "PLAYING");
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "PAUSED");
    await page.getByTestId("cancel-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "CANCELLED");

    await page.getByTestId("toggle-reduced-motion-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED");

    // Model switch roulette -> slots -> roulette (checks fresh TextureSource remount!)
    await page.getByTestId("select-model-slots_3x1").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("slots-pixi-canvas")).toBeVisible();
    await page.getByTestId("select-model-roulette_eu").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("roulette-pixi-canvas")).toBeVisible();

    for (const theme of ["dark", "light"] as const) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await page.waitForTimeout(200);
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(axe.violations, `Axe ${theme}`).toEqual([]);
    }

    await page.goto("/mobile-shell-preview", { waitUntil: "networkidle" });
    expect(await page.evaluate(() => (window as unknown as { __czActivePresentationResources?: number }).__czActivePresentationResources ?? 0)).toBe(0);
    expect(await guards.getCsp()).toEqual([]);
    expect(guards.getErrors()).toEqual([]);

    // Separate context for asset_load_error verification
    const errCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const errPage = await errCtx.newPage();
    await errCtx.route("**/art/emerald/stage/*.webp", (r) => r.fulfill({ status: 404 }));
    await errPage.goto("/mobile-shell-preview/stage/slots_3x1", { waitUntil: "networkidle" });
    await expect(errPage.getByTestId("fallback-active-notice")).toBeVisible({ timeout: 8000 });
    await expect(errPage.getByTestId("slots-svg-stage")).toBeVisible();
    await errCtx.close();

    writeFileSync(resolve(DOCS_DIR, "metrics-after-10d.json"), JSON.stringify(report, null, 2));
    await ctx.close();
  });

  test("valida GPU fisica AMD Radeon (gl-egl) para os 4 palcos", async ({ browser }, info) => {
    test.skip(info.project.name !== "real-gpu-amd-webgl");
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await injectProfiler(page);
    const gpuData: Record<string, unknown> = {};
    for (const m of MODELS) {
      await page.goto(`/mobile-shell-preview/stage/${m.id}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(300);
      if (m.webgl && m.canvasTestId) {
        const c = page.getByTestId(m.canvasTestId);
        await expect(c).toBeVisible();
        expect(await c.getAttribute("data-webgl-renderer")).toBeNull();
      }
      const rafP = sampleRaf(page, 950);
      await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
      const raf = await rafP;
      expect(raf.fps, `${m.id} GPU AMD FPS`).toBeGreaterThanOrEqual(55);
      await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
      await expect(page.getByTestId("presented-outcome-value")).toHaveText(m.expected);
      gpuData[m.id] = await page.evaluate((r) => {
        const w = window as unknown as Record<string, unknown>;
        const pf = w.__glPerFrame as number[];
        return {
          raf: r,
          cumulativeContexts: (w.__glTrace as unknown[]).length,
          avgDrawsPerFrame: pf.length ? +(pf.reduce((a, b) => a + b, 0) / pf.length).toFixed(1) : 0,
          maxDrawsPerFrame: pf.length ? Math.max(...pf) : 0,
          texUploads: Number(w.__glTexUploads),
          texturesCreated: Number(w.__glTexCreated),
        };
      }, raf);
    }
    const existing = existsSync(resolve(DOCS_DIR, "metrics-after-10d.json"))
      ? JSON.parse(readFileSync(resolve(DOCS_DIR, "metrics-after-10d.json"), "utf8"))
      : {};
    existing.modelGpuAmd = gpuData;
    writeFileSync(resolve(DOCS_DIR, "metrics-after-10d.json"), JSON.stringify(existing, null, 2));
    await ctx.close();
  });
});
