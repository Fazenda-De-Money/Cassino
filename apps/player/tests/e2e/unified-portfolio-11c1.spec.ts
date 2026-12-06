import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PLAYER_ORIGIN = process.env.PLAYER_ORIGIN || "http://player.localhost:3402";
const SHOT_DIR = path.resolve(process.cwd(), "../../docs/integration/screenshots/11c1");
const VIDEO_DIR = path.resolve(process.cwd(), "../../docs/integration/evidence/11c1");
const FPS_FILE = path.resolve(process.cwd(), "../../docs/integration/11c1-fps-evidence.json");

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

async function measureActiveFps(page: Page, triggerFn: () => Promise<void>): Promise<{ fps: number; frames: number; durationMs: number }> {
  await page.evaluate(() => {
    const g = window as unknown as { __czFps?: { start: number; frames: number; done: boolean } };
    g.__czFps = { start: performance.now(), frames: 0, done: false };
    const step = (now: number) => {
      const state = g.__czFps!;
      state.frames += 1;
      if (now - state.start < 950) {
        requestAnimationFrame(step);
      } else {
        state.done = true;
      }
    };
    requestAnimationFrame(step);
  });
  await triggerFn();
  await page.waitForFunction(() => Boolean((window as unknown as { __czFps?: { done: boolean } }).__czFps?.done), {
    timeout: 5000,
  });
  return page.evaluate(() => {
    const state = (window as unknown as { __czFps: { start: number; frames: number } }).__czFps;
    const durationMs = Math.max(1, Math.round(performance.now() - state.start));
    const fps = Number(((state.frames * 1000) / durationMs).toFixed(1));
    return { fps, frames: state.frames, durationMs };
  });
}

test.describe("CORE_ZERO 11C.1 — Portfólio Unificado (8 Cards & 8 Interfaces)", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    fs.mkdirSync(VIDEO_DIR, { recursive: true });
  });

  test("8 cards em Home/Catálogo (0 WebGL), overflow=0 em 7 resoluções, modal e navegação às 8 URLs", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const cspErrors: string[] = [];

    for (const [w, h] of [
      [320, 568],
      [360, 800],
      [390, 844],
      [430, 932],
      [768, 1024],
      [1440, 900],
      [1920, 1080],
    ] as const) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      const loadedScripts: string[] = [];
      attachCspListener(page, cspErrors);
      page.on("response", (res) => {
        if (res.request().resourceType() === "script") loadedScripts.push(res.url());
      });

      await page.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
      await expect(page.locator("[data-model-card]")).toHaveCount(4);
      await expect(page.locator("[data-demo-card]")).toHaveCount(4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      expect(loadedScripts.some((u) => /pixi|three/i.test(u))).toBe(false);

      if ((w === 390 && h === 844) || (w === 1440 && h === 900)) {
        await page.screenshot({ path: path.join(SHOT_DIR, `home-${w}x${h}.png`), fullPage: true });
        await assertCleanAxe(page, `Home ${w}x${h}`);
      }

      await page.goto(`${PLAYER_ORIGIN}/catalog`, { waitUntil: "networkidle" });
      await expect(page.locator("[data-model-card]")).toHaveCount(4);
      await expect(page.locator("[data-demo-card]")).toHaveCount(4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

      if ((w === 390 && h === 844) || (w === 1440 && h === 900)) {
        await page.screenshot({ path: path.join(SHOT_DIR, `catalog-${w}x${h}.png`), fullPage: true });
        await assertCleanAxe(page, `Catalog ${w}x${h}`);
        await page.getByRole("button", { name: "Demos Visuais (4)" }).click();
        await expect(page.locator("[data-model-card]")).toHaveCount(0);
        await expect(page.locator("[data-demo-card]")).toHaveCount(4);
        await page.getByRole("button", { name: "Todos (8)" }).click();
        await expect(page.locator("[data-model-card]")).toHaveCount(4);
      }
      await ctx.close();
    }

    expect(cspErrors).toEqual([]);
  });

  test("8 interfaces canônicas: replay anti-spoiler, context loss, demos isoladas, FPS, axe, screenshots & vídeo", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const cspErrors: string[] = [];
    const fpsReport: Record<string, { fps: number; frames: number; durationMs: number }> = {};

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    attachCspListener(page, cspErrors);

    const v1Models = [
      { id: "roulette_eu", slug: "roulette", stageSel: '[data-testid="roulette-pixi-stage"], [data-testid="roulette-svg-stage"]', fallbackId: "roulette-svg-stage", hasCanvas: true },
      { id: "slots_3x1", slug: "slots", stageSel: '[data-testid="slots-pixi-stage"], [data-testid="slots-svg-stage"]', fallbackId: "slots-svg-stage", hasCanvas: true },
      { id: "dice", slug: "dice", stageSel: '[data-testid="dice-stage"]', fallbackId: "dice-text-fallback", hasCanvas: false },
      { id: "coinflip", slug: "coinflip", stageSel: '[data-testid="coinflip-stage"]', fallbackId: "coinflip-text-fallback", hasCanvas: false },
    ] as const;

    for (const m of v1Models) {
      await page.goto(`${PLAYER_ORIGIN}/catalog`, { waitUntil: "networkidle" });
      await page.locator(`[data-model-card="${m.id}"]`).click();
      await page.waitForURL(`${PLAYER_ORIGIN}/simulation/${m.id}`);
      await page.locator(m.stageSel).first().waitFor({ state: "visible" });

      // Modal secundário acessível no Palco V1
      await page.getByTestId("toggle-stage-options-btn").click();
      await expect(page.getByTestId("stage-options-modal")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("stage-options-modal")).toHaveCount(0);

      // FPS + execução + anti-spoiler check
      fpsReport[m.id] = await measureActiveFps(page, async () => {
        await page.getByTestId("start-demo-btn").click();
        await page.waitForTimeout(80);
        const midOutcome = (await page.getByTestId("presented-outcome-value").textContent()) ?? "";
        expect(midOutcome).not.toMatch(/\(WIN|\(LOSS/i);
      });
      const skipBtn = page.getByTestId("skip-result-btn");
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click({ timeout: 1500 }).catch(() => {});
      }
      await expect(page.getByTestId("visual-state-badge")).toContainText("COMPLETED");

      // Replay anti-spoiler
      await page.getByTestId("replay-result-btn").click();
      await expect(page.getByTestId("presented-outcome-value")).not.toContainText("WIN");
      if (await skipBtn.isVisible().catch(() => false)) {
        await skipBtn.click({ timeout: 1500 }).catch(() => {});
      }
      await expect(page.getByTestId("visual-state-badge")).toContainText("COMPLETED");

      // Fallback SVG/DOM
      await page.getByTestId("toggle-fallback-btn").click();
      await expect(page.getByTestId(m.fallbackId)).toBeVisible();
      await page.getByTestId("toggle-fallback-btn").click();

      // Context loss WebGL em Roleta
      if (m.id === "roulette_eu") {
        const lostTriggered = await page.evaluate(() => {
          const canvas = document.querySelector("canvas");
          if (!canvas) return false;
          canvas.dispatchEvent(new Event("webglcontextlost"));
          return true;
        });
        if (lostTriggered) {
          await expect(page.getByTestId("fallback-active-notice")).toBeVisible();
          await page.getByTestId("toggle-fallback-btn").click();
        }
      }

      await assertCleanAxe(page, `V1 ${m.slug} 390x844`);
      await page.screenshot({ path: path.join(SHOT_DIR, `${m.slug}-390x844.png`), fullPage: true });
    }

    const demos = [
      { slug: "mines", stageSel: '[data-testid="mines-visual-board"]', fallbackSel: '[data-testid="mines-fallback"]', measureFps: false },
      { slug: "wheel", stageSel: '[data-testid="wheel-visual-stage"]', fallbackSel: '[data-testid="wheel-fallback"]', measureFps: true },
      { slug: "crash", stageSel: '[data-testid="crash-visual-stage"]', fallbackSel: '[data-testid="crash-fallback"]', measureFps: true },
      { slug: "jackpot", stageSel: '[data-testid="jackpot-visual-stage"]', fallbackSel: '[data-testid="jackpot-fallback"]', measureFps: true },
    ] as const;

    for (const d of demos) {
      const apiCalls: string[] = [];
      const listener = (urlStr: string) => {
        if (/\/api\/(wallet|verify|simulations|rounds)/i.test(urlStr)) apiCalls.push(urlStr);
      };
      const reqHandler = (req: { url: () => string }) => listener(req.url());
      page.on("request", reqHandler);

      await page.goto(`${PLAYER_ORIGIN}/catalog`, { waitUntil: "networkidle" });
      await page.locator(`[data-demo-card="${d.slug}"]`).click();
      await page.waitForURL(`${PLAYER_ORIGIN}/demos/${d.slug}`);
      await page.locator(d.stageSel).waitFor({ state: "visible" });

      if (d.measureFps) {
        fpsReport[d.slug] = await measureActiveFps(page, async () => {
          await page.getByTestId("portfolio-primary-cta").click();
        });
      } else {
        await page.getByTestId("portfolio-primary-cta").click();
      }
      await page.waitForTimeout(250);
      expect(apiCalls).toEqual([]);

      await page.getByTestId("portfolio-info-btn").click();
      await expect(page.getByTestId("portfolio-info-modal")).toBeVisible();
      await page.getByTestId("portfolio-fallback-toggle").click();
      await page.keyboard.press("Escape");
      await expect(page.locator(d.fallbackSel)).toBeVisible();
      await page.getByTestId("portfolio-info-btn").click();
      await page.getByTestId("portfolio-fallback-toggle").click();
      await page.keyboard.press("Escape");

      await assertCleanAxe(page, `Demo ${d.slug} 390x844`);
      await page.screenshot({ path: path.join(SHOT_DIR, `${d.slug}-390x844.png`), fullPage: true });
      page.off("request", reqHandler);
    }

    // Desktop screenshots das 8 interfaces
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [slug, route] of [
      ["roulette", "/simulation/roulette_eu"],
      ["slots", "/simulation/slots_3x1"],
      ["dice", "/simulation/dice"],
      ["coinflip", "/simulation/coinflip"],
      ["mines", "/demos/mines"],
      ["wheel", "/demos/wheel"],
      ["crash", "/demos/crash"],
      ["jackpot", "/demos/jackpot"],
    ] as const) {
      await page.goto(`${PLAYER_ORIGIN}${route}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOT_DIR, `${slug}-1440x900.png`), fullPage: true });
    }

    // Vídeo curto de navegação Home -> Catálogo -> Palco V1 -> Catálogo -> Demo Isolada
    await page.setViewportSize({ width: 390, height: 844 });
    const framesDir = path.join(VIDEO_DIR, "cdp-frames");
    fs.rmSync(framesDir, { recursive: true, force: true });
    fs.mkdirSync(framesDir, { recursive: true });
    let frameIdx = 0;
    const cdp = await ctx.newCDPSession(page);
    cdp.on("Page.screencastFrame", async (evt) => {
      const idx = frameIdx++;
      fs.writeFileSync(path.join(framesDir, `frame-${String(idx).padStart(5, "0")}.jpg`), Buffer.from(evt.data, "base64"));
      await cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 84, maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });

    await page.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await page.getByRole("link", { name: "Ver catálogo" }).click();
    await page.waitForURL(`${PLAYER_ORIGIN}/catalog`);
    await page.waitForTimeout(300);
    await page.locator('[data-model-card="roulette_eu"]').click();
    await page.waitForURL(`${PLAYER_ORIGIN}/simulation/roulette_eu`);
    await page.getByTestId("start-demo-btn").click();
    await page.waitForTimeout(500);
    const vSkip = page.getByTestId("skip-result-btn");
    if (await vSkip.isVisible().catch(() => false)) {
      await vSkip.click({ timeout: 1500 }).catch(() => {});
    }
    await page.waitForTimeout(300);
    await page.getByTestId("back-to-catalog-link").click();
    await page.waitForURL(`${PLAYER_ORIGIN}/catalog`);
    await page.locator('[data-demo-card="mines"]').click();
    await page.waitForURL(`${PLAYER_ORIGIN}/demos/mines`);
    await page.getByTestId("portfolio-primary-cta").click();
    await page.waitForTimeout(400);

    await cdp.send("Page.stopScreencast").catch(() => {});
    await ctx.close();

    if (frameIdx > 0) {
      const ffmpegBin = fs.existsSync("/home/curto-circuito/.local/bin/ffmpeg") ? "/home/curto-circuito/.local/bin/ffmpeg" : "ffmpeg";
      execFileSync(ffmpegBin, ["-y", "-framerate", "8", "-i", path.join(framesDir, "frame-%05d.jpg"), "-c:v", "libvpx", "-b:v", "800k", path.join(VIDEO_DIR, "portfolio-navigation-11c1.webm")], { stdio: "ignore" });
      execFileSync(ffmpegBin, ["-y", "-framerate", "8", "-i", path.join(framesDir, "frame-%05d.jpg"), "-vf", "scale=360:-1:flags=lanczos", path.join(VIDEO_DIR, "portfolio-navigation-11c1.gif")], { stdio: "ignore" });
    }
    fs.rmSync(framesDir, { recursive: true, force: true });

    fs.writeFileSync(FPS_FILE, JSON.stringify({ capturedAt: new Date().toISOString(), fpsReport }, null, 2) + "\n");
    expect(fs.existsSync(path.join(VIDEO_DIR, "portfolio-navigation-11c1.webm"))).toBe(true);
    expect(cspErrors).toEqual([]);
  });
});
