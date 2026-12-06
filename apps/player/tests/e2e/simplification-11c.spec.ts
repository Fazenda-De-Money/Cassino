import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PLAYER_ORIGIN = process.env.PLAYER_ORIGIN || "http://player.localhost:3402";
const VIDEO_DIR = path.resolve(process.cwd(), "../../docs/integration/evidence/11c");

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

test.describe("CORE_ZERO 11C — Simplificação Home, Catálogo, Palco First & Vídeo", () => {
  test.beforeAll(() => {
    fs.mkdirSync(VIDEO_DIR, { recursive: true });
  });

  test("Sprint A & P07: Home 390x844 firstCardY<=520, >=2 cards na dobra, Catálogo compacto, fontes locais e zero Pixi/Three", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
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
      const loadedFonts: string[] = [];
      attachCspListener(page, cspErrors);
      page.on("response", (res) => {
        if (res.request().resourceType() === "script") loadedScripts.push(res.url());
        if (res.request().resourceType() === "font") loadedFonts.push(res.url());
      });

      const res = await page.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
      expect(res?.headers()["content-security-policy"] ?? "").not.toContain("'unsafe-eval'");

      const m = await page.evaluate((vpH) => {
        const hero = document.querySelector('[data-shell-banner="emerald-hero"]');
        const cards = Array.from(document.querySelectorAll("[data-model-card]"));
        const firstRect = cards[0]?.getBoundingClientRect();
        const search = document.querySelector('input[type="search"]');
        const fullCards = cards.filter((c) => {
          const r = c.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= vpH;
        }).length;
        return {
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          heroH: hero ? Math.round(hero.getBoundingClientRect().height) : 0,
          firstCardY: firstRect ? Math.round(firstRect.top) : 9999,
          cardW: firstRect ? Math.round(firstRect.width) : 0,
          cardH: firstRect ? Math.round(firstRect.height) : 0,
          fullCards,
          searchFontPx: search ? parseFloat(getComputedStyle(search).fontSize) : 0,
        };
      }, h);

      expect(m.overflowX, `Overflow em Home ${w}x${h}`).toBe(false);
      expect(loadedScripts.some((u) => /pixi|three/i.test(u))).toBe(false);
      expect(loadedFonts.every((u) => u.startsWith(PLAYER_ORIGIN))).toBe(true);

      if (w === 390 && h === 844) {
        expect(m.heroH).toBeLessThanOrEqual(225);
        expect(m.firstCardY).toBeLessThanOrEqual(520);
        expect(m.fullCards).toBeGreaterThanOrEqual(2);
        expect(m.cardW).toBeLessThan(200);
        expect(m.searchFontPx).toBeGreaterThanOrEqual(16);
        await assertCleanAxe(page, "Home 390x844 Dark");

        await page.getByTestId("home-filters-trigger").click();
        await expect(page.locator("#home-filter-sheet")).toBeVisible();
        await page.getByRole("button", { name: "Aplicar" }).click();
        await expect(page.locator("#home-filter-sheet")).toHaveCount(0);
      }

      if (w === 1440) {
        await assertCleanAxe(page, "Home 1440 Dark");
        await page.getByRole("button", { name: "Ativar tema claro" }).click();
        await page.waitForTimeout(250);
        await assertCleanAxe(page, "Home 1440 Light");
      }
      await ctx.close();
    }

    const cCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const cPage = await cCtx.newPage();
    const catScripts: string[] = [];
    attachCspListener(cPage, cspErrors);
    cPage.on("response", (res) => {
      if (res.request().resourceType() === "script") catScripts.push(res.url());
    });
    await cPage.goto(`${PLAYER_ORIGIN}/catalog`, { waitUntil: "networkidle" });
    const catMetrics = await cPage.evaluate(() => {
      const cards = Array.from(document.querySelectorAll("[data-model-card]"));
      const firstRect = cards[0]?.getBoundingClientRect();
      return {
        count: cards.length,
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        firstCardH: firstRect ? Math.round(firstRect.height) : 9999,
        hasPromoRtp: cards.some((c) => /RTP|multiplicador|usuários ativos/i.test(c.textContent ?? "")),
      };
    });
    expect(catMetrics.count).toBe(4);
    expect(catMetrics.overflowX).toBe(false);
    expect(catMetrics.firstCardH).toBeLessThan(280);
    expect(catMetrics.hasPromoRtp).toBe(false);
    expect(catScripts.some((u) => /pixi|three/i.test(u))).toBe(false);
    await assertCleanAxe(cPage, "Catalog 390x844");
    await cCtx.close();

    expect(cspErrors).toEqual([]);
  });

  test("Sprint B: Palco First (<250px) nos 4 modelos, lazy analytics e vídeo Home -> Palco", async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const cspErrors: string[] = [];
    attachCspListener(page, cspErrors);

    for (const m of [
      { id: "roulette_eu", selector: '[data-testid="roulette-pixi-stage"], [data-testid="roulette-svg-stage"]', fallbackId: "roulette-svg-stage", hasToggle: true },
      { id: "slots_3x1", selector: '[data-testid="slots-pixi-stage"], [data-testid="slots-svg-stage"]', fallbackId: "slots-svg-stage", hasToggle: true },
      { id: "dice", selector: '[data-testid="dice-stage"]', fallbackId: "dice-stage", hasToggle: false },
      { id: "coinflip", selector: '[data-testid="coinflip-stage"]', fallbackId: "coinflip-stage", hasToggle: false },
    ] as const) {
      await page.goto(`${PLAYER_ORIGIN}/simulation/${m.id}`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("emerald-presentation-stage")).toBeVisible();
      await page.locator(m.selector).first().waitFor({ state: "visible" });

      const pos = await page.evaluate((sel) => {
        const heading = document.querySelector("h1")?.getBoundingClientRect().top ?? 0;
        const stage = document.querySelector(sel)?.getBoundingClientRect().top ?? 9999;
        const controls = document.querySelector('[data-testid="educational-parameter-panel"]')?.getBoundingClientRect().top ?? 9999;
        const result = document.querySelector('[data-testid="outcome-and-replay-panel"]')?.getBoundingClientRect().top ?? 9999;
        return {
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          headingY: Math.round(heading),
          stageY: Math.round(stage),
          controlsY: Math.round(controls),
          resultY: Math.round(result),
        };
      }, m.selector);

      expect(pos.overflowX).toBe(false);
      expect(pos.stageY, `${m.id} stageY`).toBeLessThan(250);
      expect(pos.headingY).toBeLessThan(pos.stageY);
      expect(pos.stageY).toBeLessThan(pos.controlsY);
      expect(pos.controlsY).toBeLessThan(pos.resultY);

      if (m.hasToggle) {
        await page.getByTestId("toggle-fallback-btn").click();
        await expect(page.getByTestId(m.fallbackId)).toBeVisible();
        await page.getByTestId("toggle-fallback-btn").click();
      }
    }

    // Lazy analytics carrega apenas quando expandido
    await expect(page.getByTestId("simulation-secondary-analytics")).toHaveCount(0);
    await page.getByTestId("toggle-secondary-analytics-btn").click();
    await expect(page.getByTestId("simulation-secondary-analytics")).toBeVisible({ timeout: 10000 });
    await assertCleanAxe(page, "Stage + Secondary Analytics 390x844");

    // Vídeo curto Home -> Palco em 390x844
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
      quality: 84,
      maxWidth: 390,
      maxHeight: 844,
      everyNthFrame: 1,
    });

    await page.goto(`${PLAYER_ORIGIN}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    await page.locator('[data-model-card="roulette_eu"]').click();
    await page.waitForURL(`${PLAYER_ORIGIN}/simulation/roulette_eu`);
    await page.locator('[data-testid="roulette-pixi-stage"], [data-testid="roulette-svg-stage"]').first().waitFor({ state: "visible" });
    await page.waitForTimeout(350);
    await page.getByTestId("start-demo-btn").click();
    await page.waitForTimeout(600);
    await page.getByTestId("skip-result-btn").click();
    await page.waitForTimeout(450);

    await cdp.send("Page.stopScreencast").catch(() => {});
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
          "800k",
          path.join(VIDEO_DIR, "home-to-stage-11c.webm"),
        ],
        { stdio: "ignore" },
      );
      execFileSync(
        ffmpegBin,
        [
          "-y",
          "-framerate",
          "8",
          "-i",
          path.join(framesDir, "frame-%05d.jpg"),
          "-vf",
          "scale=360:-1:flags=lanczos",
          path.join(VIDEO_DIR, "home-to-stage-11c.gif"),
        ],
        { stdio: "ignore" },
      );
    }
    fs.rmSync(framesDir, { recursive: true, force: true });
    expect(fs.existsSync(path.join(VIDEO_DIR, "home-to-stage-11c.webm"))).toBe(true);
    expect(cspErrors).toEqual([]);
  });
});
