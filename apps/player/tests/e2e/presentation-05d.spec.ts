import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const DOCS_DIR = resolve(process.cwd(), "../../docs/presentation-05d");
const SHOTS_DIR = resolve(DOCS_DIR, "screenshots");
const DEMOS_DIR = resolve(DOCS_DIR, "demos");
const FFMPEG_BIN = "/home/curto-circuito/.local/bin/ffmpeg";

const VIEWPORTS = [
  { w: 320, h: 568, file: "mobile-320x568.png" },
  { w: 360, h: 800, file: "mobile-360x800.png" },
  { w: 390, h: 844, file: "mobile-390x844.png" },
  { w: 430, h: 932, file: "mobile-430x932.png" },
  { w: 768, h: 1024, file: "tablet-768x1024.png" },
  { w: 844, h: 390, file: "landscape-844x390.png" },
  { w: 1024, h: 768, file: "desktop-1024x768.png" },
] as const;

const FORBIDDEN = ["localhost", "127.0.0.1", "worktree", "gateway", "ledger", "sha-256", "slot 01"];

const MODEL_EXPECTATIONS = [
  { id: "roulette_eu", expectedOutcome: "19:RED (WIN_RED)" },
  { id: "slots_3x1", expectedOutcome: "CHERRY|LEMON|CHERRY (DOUBLE_CHERRY)" },
  { id: "dice", expectedOutcome: "6 (WIN_EXACT)" },
  { id: "coinflip", expectedOutcome: "CARA (WIN_MATCH)" },
] as const;

test.describe("CORE_ZERO Mission 05D — Emerald Presentation & Motion System", () => {
  test.beforeAll(() => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(DEMOS_DIR, { recursive: true });
  });

  test("valida 7 viewports (0px overflow, alvos >=44px, fontes >=16px, sem colisões) e captura telas responsivas", async ({
    page,
  }) => {
    await page.goto("/mobile-shell-preview/stage/roulette_eu", { waitUntil: "networkidle" });
    await page.waitForTimeout(250);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.waitForTimeout(100);

      const m = await page.evaluate((terms) => {
        const vis = (el: Element | null) => {
          if (!el) return false;
          const s = getComputedStyle(el);
          if (s.display === "none" || s.visibility === "hidden") return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };
        const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
        const meta = document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "";
        const controls = Array.from(
          document.querySelectorAll("#mobile-preview-shell button, #mobile-preview-shell a, #mobile-preview-shell input, #mobile-preview-shell select"),
        ).filter((el) => vis(el));

        const lt44 = controls
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { text: (el.textContent || "").trim(), w: Math.round(r.width), h: Math.round(r.height) };
          })
          .filter((r) => r.w < 43.5 || r.h < 43.5);

        const smallInputs = Array.from(document.querySelectorAll("#mobile-preview-shell input, #mobile-preview-shell select"))
          .filter((el) => vis(el) && getComputedStyle(el).fontSize !== "")
          .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 15.5)
          .map((el) => el.getAttribute("data-testid") || el.tagName);

        const rects = controls.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            txt: (el.textContent || el.getAttribute("data-testid") || el.tagName).trim(),
            l: r.left, t: r.top, r: r.right, b: r.bottom,
          };
        });
        const overlaps: Array<[string, string]> = [];
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i]!;
            const b = rects[j]!;
            if (a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5) {
              overlaps.push([a.txt, b.txt]);
            }
          }
        }
        const bodyLower = (document.body.innerText || "").toLowerCase();
        return {
          overflowPx,
          zoomAllowed: !/maximum-scale=1|user-scalable=no/i.test(meta),
          hasCover: meta.includes("viewport-fit=cover"),
          lt44,
          smallInputs,
          overlaps,
          forbidden: terms.filter((t) => bodyLower.includes(t)),
        };
      }, FORBIDDEN);

      expect(m.overflowPx, `Overflow at ${vp.w}x${vp.h}`).toBe(0);
      expect(m.zoomAllowed).toBe(true);
      expect(m.hasCover).toBe(true);
      expect(m.lt44, `Alvos < 44px em ${vp.w}x${vp.h}`).toEqual([]);
      expect(m.smallInputs, `Fontes < 16px em ${vp.w}x${vp.h}`).toEqual([]);
      expect(m.overlaps, `Sobreposições em ${vp.w}x${vp.h}`).toEqual([]);
      expect(m.forbidden).toEqual([]);

      await page.screenshot({ path: resolve(SHOTS_DIR, vp.file) });
    }
  });

  test("executa 4 modelos, replay, fallback/WebGL loss, reduced motion, lazy PixiJS, grava métricas e vídeos", async ({
    browser,
  }) => {
    const metricsReport: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      viewportUnderTest: "390x844",
      models: {},
    };

    // Verifica que a home /mobile-shell-preview NÃO carrega PixiJS
    const homeCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const homePage = await homeCtx.newPage();
    const homeResources: string[] = [];
    homePage.on("response", (res) => {
      if (res.url().includes(".js")) homeResources.push(res.url());
    });
    const t0 = Date.now();
    await homePage.goto("/mobile-shell-preview", { waitUntil: "networkidle" });
    const homeLoadMs = Date.now() - t0;
    const pixiOnHome = homeResources.some((u) => u.toLowerCase().includes("pixi"));
    expect(pixiOnHome).toBe(false);
    metricsReport.homeCatalog = { loadTimeMs: homeLoadMs, pixiChunkLoaded: pixiOnHome };
    await homeCtx.close();

    for (const model of MODEL_EXPECTATIONS) {
      const tmpFramesDir = resolve(DEMOS_DIR, `_tmp_${model.id}`);
      rmSync(tmpFramesDir, { recursive: true, force: true });
      mkdirSync(tmpFramesDir, { recursive: true });

      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      const stageResources: string[] = [];
      page.on("response", (res) => {
        if (res.url().includes(".js")) stageResources.push(res.url());
      });

      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Performance.enable");

      const loadStart = Date.now();
      await page.goto(`/mobile-shell-preview/stage/${model.id}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(250);
      const loadTimeMs = Date.now() - loadStart;
      const heapBefore = (await cdp.send("Performance.getMetrics")).metrics.find(
        (x) => x.name === "JSHeapUsedSize",
      )?.value ?? 0;

      const stage = page.getByTestId("emerald-presentation-stage");
      await expect(stage).toHaveAttribute("data-visual-state", "IDLE");
      const webglCanvasActive = (await page.locator('[data-testid$="-pixi-canvas"]').count()) > 0;
      await page.screenshot({ path: resolve(SHOTS_DIR, `${model.id}-initial.png`) });

      await page.evaluate(() => window.scrollTo({ top: 120, behavior: "instant" as ScrollBehavior }));
      await page.waitForTimeout(80);

      let frameIdx = 0;
      cdp.on("Page.screencastFrame", (evt) => {
        const name = `frame_${String(frameIdx++).padStart(4, "0")}.png`;
        writeFileSync(resolve(tmpFramesDir, name), Buffer.from(evt.data, "base64"));
        void cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", {
        format: "png",
        maxWidth: 390,
        maxHeight: 844,
        everyNthFrame: 1,
      });

      // Inicia demonstração e mede FPS real via rAF durante PLAYING mantendo palco visível
      const fpsPromise = page.evaluate(
        () =>
          new Promise<{ fps: number; frames: number }>((resolveFps) => {
            const times: number[] = [];
            const start = performance.now();
            function step(now: number) {
              times.push(now);
              if (now - start < 950) {
                requestAnimationFrame(step);
              } else {
                const elapsedSec = (times[times.length - 1]! - times[0]!) / 1000;
                resolveFps({
                  frames: times.length,
                  fps: elapsedSec > 0 ? Number(((times.length - 1) / elapsedSec).toFixed(1)) : 0,
                });
              }
            }
            requestAnimationFrame(step);
          }),
      );

      await page.getByTestId("start-demo-btn").evaluate((btn) => (btn as HTMLButtonElement).click());
      await page.waitForTimeout(500);
      await expect(stage).toHaveAttribute("data-visual-state", "PLAYING");
      await page.screenshot({ path: resolve(SHOTS_DIR, `${model.id}-playing.png`) });
      const fpsSample = await fpsPromise;

      await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6000 });
      await page.waitForTimeout(180);
      await cdp.send("Page.stopScreencast").catch(() => {});
      await expect(page.getByTestId("presented-outcome-value")).toHaveText(model.expectedOutcome);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${model.id}-result.png`) });

      if (frameIdx > 0) {
        const pattern = resolve(tmpFramesDir, "frame_%04d.png");
        const webmOut = resolve(DEMOS_DIR, `${model.id}-demo.webm`);
        const gifOut = resolve(DEMOS_DIR, `${model.id}-demo.gif`);
        execFileSync(FFMPEG_BIN, [
          "-y", "-framerate", "12", "-i", pattern,
          "-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p", "-b:v", "350k", webmOut,
        ]);
        execFileSync(FFMPEG_BIN, [
          "-y", "-framerate", "12", "-i", pattern,
          "-vf", "fps=12,scale=360:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse",
          gifOut,
        ]);
      }
      rmSync(tmpFramesDir, { recursive: true, force: true });

      const heapAfter = (await cdp.send("Performance.getMetrics")).metrics.find(
        (x) => x.name === "JSHeapUsedSize",
      )?.value ?? 0;

      // Replay idempotente
      await page.getByTestId("replay-result-btn").click();
      await expect(stage).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6000 });
      await expect(page.getByTestId("replay-counter-note")).toContainText("Replays nesta sessão: 1");

      // Fallback acessível (manual + preserva resultado)
      await page.getByTestId("toggle-fallback-btn").click();
      await expect(page.getByTestId("fallback-active-notice")).toBeVisible();
      await page.screenshot({ path: resolve(SHOTS_DIR, `${model.id}-fallback.png`) });
      await page.getByTestId("toggle-fallback-btn").click();

      if (model.id === "roulette_eu") {
        await page.getByTestId("educational-parameter-panel").screenshot({
          path: resolve(SHOTS_DIR, "controls-panel.png"),
        });

        // Testa rejeição de valor inválido
        await page.getByTestId("param-stake-input").fill("50");
        await expect(page.getByTestId("param-validation-error")).toBeVisible();
        await expect(page.getByTestId("start-demo-btn")).toBeDisabled();
        await page.getByTestId("restore-params-btn").click();

        // Laboratório de 8 estados + WebGL context loss + payload inválido
        await page.getByTestId("toggle-state-lab-btn").click();
        await expect(page.getByTestId("state-pill-PAUSED")).toBeVisible();
        await page.getByTestId("renderer-state-lab").screenshot({
          path: resolve(SHOTS_DIR, "states-lab.png"),
        });
        await page.getByTestId("simulate-webgl-loss-btn").click();
        await expect(page.getByTestId("fallback-active-notice")).toContainText("perda de contexto WebGL");
        await page.getByTestId("simulate-invalid-payload-btn").click();
        await expect(page.getByTestId("stage-error-panel")).toBeVisible();
        await page.getByTestId("recover-error-btn").click();
        await expect(stage).toHaveAttribute("data-visual-state", "IDLE");
      }

      // Navegação para fora -> verifica desmontagem limpa (0 recursos ativos)
      await page.getByTestId("back-to-catalog-link").click();
      await expect(page).toHaveURL(/\/mobile-shell-preview$/);
      const activeResourcesAfterUnmount = await page.evaluate(
        () => window.__czActivePresentationResources ?? 0,
      );
      expect(activeResourcesAfterUnmount).toBe(0);

      (metricsReport.models as Record<string, unknown>)[model.id] = {
        loadTimeMs,
        fpsDuringPlay: fpsSample.fps,
        heapBeforeBytes: heapBefore,
        heapAfterBytes: heapAfter,
        stageJsChunksCount: stageResources.length,
        webglCanvasActive,
        recordedFrames: frameIdx,
        activeResourcesAfterUnmount,
      };

      await ctx.close();
    }

    // Reduced motion instant completion
    const rmCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto("/mobile-shell-preview/stage/dice", { waitUntil: "networkidle" });
    await rmPage.getByTestId("start-demo-btn").click();
    await expect(rmPage.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED");
    await rmCtx.close();

    writeFileSync(resolve(DOCS_DIR, "metrics-raw.json"), JSON.stringify(metricsReport, null, 2));
  });

  test("passa axe-core WCAG 2.1 AA em temas dark e light em mobile e desktop", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto("/mobile-shell-preview/stage/roulette_eu", { waitUntil: "networkidle" });

    for (const theme of ["dark", "light"] as const) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
      }, theme);
      await page.waitForTimeout(240);
      for (const [w, h] of [[390, 844], [1024, 768]] as const) {
        await page.setViewportSize({ width: w, height: h });
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(results.violations, `Axe ${theme} ${w}x${h}`).toEqual([]);
      }
      if (theme === "light") {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: resolve(SHOTS_DIR, "light-theme-390x844.png") });
      }
    }
    await ctx.close();
  });
});
