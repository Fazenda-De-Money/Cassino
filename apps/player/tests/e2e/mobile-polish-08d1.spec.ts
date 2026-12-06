import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const DOCS_08D1 = resolve(process.cwd(), "../../docs/mobile-polish-08d1");
const AFTER_SHOTS = resolve(DOCS_08D1, "screenshots/after");

const VIEWPORTS_11 = [
  { width: 320, height: 568, shot: "viewport-320x568.png" },
  { width: 360, height: 640, shot: null },
  { width: 360, height: 800, shot: "home-preview-360x800.png" },
  { width: 375, height: 812, shot: null },
  { width: 390, height: 844, shot: "home-preview-390x844.png" },
  { width: 393, height: 852, shot: null },
  { width: 412, height: 915, shot: null },
  { width: 430, height: 932, shot: null },
  { width: 768, height: 1024, shot: "viewport-768x1024.png" },
  { width: 1024, height: 768, shot: "viewport-1024x768.png" },
  { width: 844, height: 390, shot: "home-preview-844x390.png" },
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
        const avg = deltas.length ? deltas.reduce((s, d) => s + d, 0) / deltas.length : 0;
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

test.describe("CORE_ZERO Mission 08D.1 — 11 Viewports, Native Polish, AVIF/WebP e CoinFlip 60 FPS", () => {
  test.beforeAll(() => {
    mkdirSync(AFTER_SHOTS, { recursive: true });
  });

  test("valida 11 viewports, formularios 16px, touch >=48px, drawer/filtros, AVIF e screenshots", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-software-swiftshader");
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await ctx.addInitScript(() => {
      const w = window as unknown as { __czCsp?: string[]; __czLongTasks?: number[] };
      w.__czCsp = [];
      w.__czLongTasks = [];
      document.addEventListener("securitypolicyviolation", (e) => { w.__czCsp?.push(e.violatedDirective); });
      if ("PerformanceObserver" in window) {
        try {
          new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__czLongTasks?.push(e.duration); }).observe({ type: "longtask", buffered: true });
        } catch {}
      }
    });

    const imgBytes: Array<{ url: string; bytes: number }> = [];
    page.on("response", (res) => {
      if (res.url().includes("/art/emerald/")) {
        imgBytes.push({ url: res.url().replace("http://127.0.0.1:3304", ""), bytes: Number(res.headers()["content-length"] ?? 0) });
      }
    });

    await page.goto("/mobile-shell-preview", { waitUntil: "networkidle" });
    const decodeStats = await page.evaluate(async () => {
      const out = [];
      for (const img of Array.from(document.querySelectorAll("img"))) {
        const t0 = performance.now();
        await img.decode().catch(() => {});
        out.push({
          src: img.currentSrc.replace("http://127.0.0.1:3304", ""),
          decodeMs: Number((performance.now() - t0).toFixed(2)),
          naturalWidth: img.naturalWidth,
        });
      }
      return out;
    });
    expect(decodeStats.every((d) => /\.(avif|webp)$/i.test(d.src) && d.naturalWidth > 0)).toBe(true);

    // Sticky hover check em contexto touch
    const firstCard = page.locator('[data-model-card="roulette_eu"]');
    await firstCard.dispatchEvent("pointerdown", { pointerType: "touch" });
    await page.waitForTimeout(80);
    const overlayOpacity = await firstCard.locator(".cz-card-hover-overlay").evaluate((el) => getComputedStyle(el).opacity);
    expect(Number(overlayOpacity)).toBe(0);

    const vpResults: Array<{ viewport: string; overflowPx: number }> = [];
    for (const vp of VIEWPORTS_11) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(110);
      const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflowPx, `Overflow home ${vp.width}x${vp.height}`).toBeLessThanOrEqual(0);
      vpResults.push({ viewport: `${vp.width}x${vp.height}`, overflowPx });
      if (vp.shot) await page.screenshot({ path: resolve(AFTER_SHOTS, vp.shot) });
    }

    // Drawer + Focus trap + FilterSheet + Alvos >= 48px
    await page.setViewportSize({ width: 390, height: 844 });
    const heroPrimary = page.getByRole("link", { name: "Explorar Simulações" });
    expect((await heroPrimary.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    const searchBox = page.locator("#preview-search");
    expect(await searchBox.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);

    const drawerTrigger = page.getByRole("button", { name: "Abrir menu de navegação" });
    await drawerTrigger.click();
    await expect(page.getByRole("dialog", { name: /Navegação/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: /Navegação/i })).toBeHidden();
    const focusedBack = await drawerTrigger.evaluate((el) => document.activeElement === el);
    expect(focusedBack).toBe(true);

    const filterBtn = page.getByRole("button", { name: /^Filtros/i });
    expect((await filterBtn.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await filterBtn.click();
    await expect(page.getByRole("dialog", { name: /Filtros de Simulação/i })).toBeVisible();
    await page.getByRole("button", { name: "Aplicar" }).click();
    await expect(page.getByRole("dialog", { name: /Filtros de Simulação/i })).toBeHidden();

    for (const theme of ["dark", "light"] as const) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await page.waitForTimeout(240);
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(axe.violations, `Axe home ${theme}`).toEqual([]);
    }

    // Login & Register >= 16px + meta viewport + theme-color + 11 viewports em /login
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
    const loginMeta = await page.evaluate(() => ({
      viewport: document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "",
      themeColorCount: document.querySelectorAll('meta[name="theme-color"]').length,
      inputs: Array.from(document.querySelectorAll("input")).map((el) => ({
        fontSizePx: parseFloat(getComputedStyle(el).fontSize),
        heightPx: Math.round(el.getBoundingClientRect().height),
      })),
    }));
    expect(loginMeta.viewport).toContain("viewport-fit=cover");
    expect(loginMeta.viewport).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?(\D|$)/i);
    expect(loginMeta.themeColorCount).toBeGreaterThanOrEqual(1);
    expect(loginMeta.inputs.every((i) => i.fontSizePx >= 16 && i.heightPx >= 48)).toBe(true);
    await page.screenshot({ path: resolve(AFTER_SHOTS, "login-390x844.png") });
    const axeLogin = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(axeLogin.violations).toEqual([]);

    await page.goto("/register", { waitUntil: "networkidle" });
    const regInputMinFont = await page.evaluate(() =>
      Math.min(...Array.from(document.querySelectorAll("input, select")).map((el) => parseFloat(getComputedStyle(el).fontSize))),
    );
    expect(regInputMinFont).toBeGreaterThanOrEqual(16);

    const cspViolations = await page.evaluate(() => (window as unknown as { __czCsp?: string[] }).__czCsp ?? []);
    expect(cspViolations).toEqual([]);
    writeFileSync(resolve(DOCS_08D1, "metrics-after-08d1.json"), JSON.stringify({
      capturedAtIso: new Date().toISOString(),
      limitations: { PLAYWRIGHT_WEBKIT: "UNAVAILABLE_OFFLINE", MOBILE_PHYSICAL_DEVICE: "NOT_VALIDATED" },
      vpResults,
      imgBytes,
      decodeStats,
      loginMeta,
      regInputMinFont,
      cspViolations: cspViolations.length,
    }, null, 2));
    await ctx.close();
  });

  test("valida CoinFlip sem layout thrash, 4 palcos, 11 viewports em palco e axe-core", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-software-swiftshader");
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await ctx.addInitScript(() => {
      const w = window as unknown as { __czCsp?: string[] };
      w.__czCsp = [];
      document.addEventListener("securitypolicyviolation", (e) => { w.__czCsp?.push(e.violatedDirective); });
    });

    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Performance.enable");
    await page.goto("/mobile-shell-preview/stage/coinflip", { waitUntil: "networkidle" });
    await page.evaluate(() => window.scrollTo({ top: 100, behavior: "instant" }));
    await page.waitForTimeout(160);

    expect((await page.getByTestId("start-demo-btn").boundingBox())!.height).toBeGreaterThanOrEqual(48);

    const beforeM = (await cdp.send("Performance.getMetrics")).metrics;
    await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "PLAYING");
    await page.waitForTimeout(80);
    const rafStats = await sampleRafStats(page, 850);
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
    const afterM = (await cdp.send("Performance.getMetrics")).metrics;
    const playingRenderCount = await page.evaluate(() => window.__czPlayingRenderCount ?? 0);

    const coinflipAfter = {
      ...rafStats,
      playingRenderCount,
      layoutCountDelta: getMetric(afterM, "LayoutCount") - getMetric(beforeM, "LayoutCount"),
      recalcStyleDelta: getMetric(afterM, "RecalcStyleCount") - getMetric(beforeM, "RecalcStyleCount"),
      scriptDurationDeltaMs: Number(((getMetric(afterM, "ScriptDuration") - getMetric(beforeM, "ScriptDuration")) * 1000).toFixed(2)),
      heapAfterBytes: getMetric(afterM, "JSHeapUsedSize"),
    };
    expect(coinflipAfter.layoutCountDelta).toBeLessThanOrEqual(10);
    expect(coinflipAfter.playingRenderCount).toBeLessThanOrEqual(4);

    await expect(page.getByTestId("presented-outcome-value")).toHaveText("CARA (WIN_MATCH)");
    const outcomeUserSelect = await page.getByTestId("presented-outcome-value").evaluate((el) => getComputedStyle(el).userSelect);
    expect(outcomeUserSelect).toBe("text");
    await page.screenshot({ path: resolve(AFTER_SHOTS, "coinflip-result-390x844.png") });

    // Replay captura coinflip-playing-390x844.png + reduced-motion + erro validação
    await page.getByTestId("panel-replay-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await page.waitForTimeout(450);
    await page.screenshot({ path: resolve(AFTER_SHOTS, "coinflip-playing-390x844.png") });
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });

    // 11 viewports no palco coinflip
    for (const vp of VIEWPORTS_11) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(80);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ov, `Overflow palco ${vp.width}x${vp.height}`).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 390, height: 844 });

    for (const theme of ["dark", "light"] as const) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await page.waitForTimeout(240);
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(axe.violations, `Axe coinflip ${theme}`).toEqual([]);
      if (theme === "light") await page.screenshot({ path: resolve(AFTER_SHOTS, "coinflip-light-390x844.png") });
    }
    await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });

    // Reduced motion + validation error + 4 modelos + unmount check
    await page.getByTestId("toggle-reduced-motion-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-reduced-motion", "true");
    await page.getByTestId("param-stake-input").fill("50");
    await expect(page.getByTestId("param-validation-error")).toBeVisible();
    await page.getByTestId("restore-params-btn").evaluate((b) => (b as HTMLButtonElement).click());

    for (const id of ["roulette_eu", "slots_3x1", "dice"] as const) {
      await page.getByTestId(`select-model-${id}`).evaluate((b) => (b as HTMLButtonElement).click());
      if (id === "roulette_eu") {
        await page.evaluate(() => window.scrollTo({ top: 100, behavior: "instant" }));
        await page.waitForTimeout(200);
        await page.screenshot({ path: resolve(AFTER_SHOTS, "roulette-390x844.png") });
      }
    }

    await page.getByTestId("back-to-catalog-link").evaluate((el) => (el as HTMLAnchorElement).click());
    await expect(page).toHaveURL(/\/mobile-shell-preview$/);
    const activeResourcesAfterUnmount = await page.evaluate(() => window.__czActivePresentationResources ?? 0);
    expect(activeResourcesAfterUnmount).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __czCsp?: string[] }).__czCsp ?? [])).toEqual([]);

    const prevRaw = JSON.parse((await import("node:fs")).readFileSync(resolve(DOCS_08D1, "metrics-after-08d1.json"), "utf8"));
    prevRaw.coinflipAfterSwiftShader = { ...coinflipAfter, activeResourcesAfterUnmount };
    writeFileSync(resolve(DOCS_08D1, "metrics-after-08d1.json"), JSON.stringify(prevRaw, null, 2));
    await ctx.close();
  });

  test("valida CoinFlip 60 FPS em GPU fisica AMD Radeon (gl-egl) sem layout thrash", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-real-gpu-amd");
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Performance.enable");
    await page.goto("/mobile-shell-preview/stage/coinflip", { waitUntil: "networkidle" });
    await page.evaluate(() => window.scrollTo({ top: 100, behavior: "instant" }));
    await page.waitForTimeout(180);
    const m0 = (await cdp.send("Performance.getMetrics")).metrics;
    await page.getByTestId("start-demo-btn").evaluate((b) => (b as HTMLButtonElement).click());
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "PLAYING");
    await page.waitForTimeout(80);
    const gpuRaf = await sampleRafStats(page, 850);
    await expect(page.getByTestId("emerald-presentation-stage")).toHaveAttribute("data-visual-state", "COMPLETED", { timeout: 6500 });
    const m1 = (await cdp.send("Performance.getMetrics")).metrics;
    const gpuMetrics = {
      ...gpuRaf,
      layoutCountDelta: getMetric(m1, "LayoutCount") - getMetric(m0, "LayoutCount"),
      recalcStyleDelta: getMetric(m1, "RecalcStyleCount") - getMetric(m0, "RecalcStyleCount"),
      playingRenderCount: await page.evaluate(() => window.__czPlayingRenderCount ?? 0),
    };
    expect(gpuMetrics.fps).toBeGreaterThanOrEqual(58);
    expect(gpuMetrics.layoutCountDelta).toBeLessThanOrEqual(10);
    const prevRaw = JSON.parse((await import("node:fs")).readFileSync(resolve(DOCS_08D1, "metrics-after-08d1.json"), "utf8"));
    prevRaw.coinflipAfterAmdGpu = gpuMetrics;
    writeFileSync(resolve(DOCS_08D1, "metrics-after-08d1.json"), JSON.stringify(prevRaw, null, 2));
    await ctx.close();
  });
});
