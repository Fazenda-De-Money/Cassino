import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../../../..");
const DOCS_DIR = resolve(REPO_ROOT, "docs/portfolio-10d1");
const SHOTS_DIR = resolve(DOCS_DIR, "screenshots");
const DEMOS_DIR = resolve(DOCS_DIR, "demos");
const FFMPEG_BIN = existsSync("/home/curto-circuito/.local/bin/ffmpeg") ? "/home/curto-circuito/.local/bin/ffmpeg" : "ffmpeg";

const GALLERY_VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 844, height: 390 },
  { width: 1440, height: 900 },
] as const;

const GAME_SLUGS = ["roulette", "slots", "dice", "coinflip", "mines", "wheel", "crash", "jackpot"] as const;

async function installCspTracker(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations?: string[] };
    w.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      w.__cspViolations?.push(e.violatedDirective);
    });
  });
}

async function readCspViolations(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []);
}

test.describe("Mission 10D.1 Experimental Portfolio & 8 Visual Interfaces", () => {
  test("valida galeria mobile-first, 8 interfaces sem poluicao tecnica, a11y e videos", async ({ browser }) => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(DEMOS_DIR, { recursive: true });

    const metrics: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      galleryOverflow: [],
      games: {},
    };

    // 1) Galeria Experimental: 0 WebGL, 8 cards, 7 viewports, WCAG AA dark/light
    const gCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const gPage = await gCtx.newPage();
    await installCspTracker(gPage);

    await gPage.goto("/mobile-shell-preview/portfolio", { waitUntil: "networkidle" });
    await expect(gPage.locator('[data-testid^="portfolio-card-"]')).toHaveCount(8);
    expect(await gPage.locator("canvas").count()).toBe(0);

    const imgBroken = await gPage.evaluate(() =>
      Array.from(document.querySelectorAll("img")).filter((img) => !img.complete || img.naturalWidth === 0).length,
    );
    expect(imgBroken).toBe(0);

    for (const vp of GALLERY_VIEWPORTS) {
      await gPage.setViewportSize(vp);
      const ov = await gPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ov, `Overflow galeria ${vp.width}x${vp.height}`).toBeLessThanOrEqual(0);
      (metrics.galleryOverflow as Array<unknown>).push({ viewport: `${vp.width}x${vp.height}`, overflowPx: ov });
      if (vp.width === 390) await gPage.screenshot({ path: resolve(SHOTS_DIR, "gallery-mobile-390x844.png") });
      if (vp.width === 768) await gPage.screenshot({ path: resolve(SHOTS_DIR, "gallery-tablet-768x1024.png") });
      if (vp.width === 1440) await gPage.screenshot({ path: resolve(SHOTS_DIR, "gallery-desktop-1440x900.png") });
    }

    await gPage.setViewportSize({ width: 390, height: 844 });
    const axeDark = await new AxeBuilder({ page: gPage }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeDark.violations).toEqual([]);
    await gPage.getByRole("button", { name: /Ativar tema claro|Ativar tema escuro/i }).click();
    const axeLight = await new AxeBuilder({ page: gPage }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeLight.violations).toEqual([]);
    expect(await readCspViolations(gPage)).toEqual([]);
    await gCtx.close();

    // 2) Cada uma das 8 interfaces: fluxo real, vídeo CDP->FFmpeg, desktop, fallback e zero poluição técnica
    for (const slug of GAME_SLUGS) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await installCspTracker(page);

      await page.goto(`/mobile-shell-preview/portfolio/${slug}`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("portfolio-game-shell")).toBeVisible();
      expect(await page.getByTestId("data-source-badge").count()).toBe(0);
      expect(await page.getByTestId("sdk-runtime-badge").count()).toBe(0);
      expect(await page.getByTestId("educational-parameter-panel").count()).toBe(0);

      await page.screenshot({ path: resolve(SHOTS_DIR, `${slug}-initial.png`) });

      const tmpFrames = resolve(DEMOS_DIR, `_tmp_${slug}`);
      rmSync(tmpFrames, { recursive: true, force: true });
      mkdirSync(tmpFrames, { recursive: true });
      const cdp = await ctx.newCDPSession(page);
      let fIdx = 0;
      cdp.on("Page.screencastFrame", (evt) => {
        writeFileSync(resolve(tmpFrames, `frame_${String(fIdx++).padStart(4, "0")}.png`), Buffer.from(evt.data, "base64"));
        void cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", { format: "png", maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });

      if (slug === "mines") {
        await page.getByTestId("mines-tile-0").click();
        await page.waitForTimeout(250);
        await page.getByTestId("mines-tile-6").click();
        await page.waitForTimeout(250);
        await page.getByTestId("portfolio-primary-cta").click();
        await page.waitForTimeout(300);
        await expect(page.getByTestId("portfolio-outcome-bar")).toContainText("3 gemas reveladas");
      } else {
        await page.getByTestId("portfolio-primary-cta").click();
        await expect(page.getByTestId("portfolio-primary-cta")).toBeEnabled({ timeout: 15000 });
        await page.waitForTimeout(250);
      }

      await cdp.send("Page.stopScreencast").catch(() => {});
      await cdp.detach().catch(() => {});

      const webmPath = resolve(DEMOS_DIR, `${slug}-demo.webm`);
      if (fIdx > 0) {
        execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-framerate", "12", "-i", resolve(tmpFrames, "frame_%04d.png"), "-c:v", "libvpx-vp9", "-b:v", "340k", "-pix_fmt", "yuv420p", webmPath]);
      }
      rmSync(tmpFrames, { recursive: true, force: true });

      const outcomeText = await page.getByTestId("portfolio-outcome-bar").innerText();
      await page.screenshot({ path: resolve(SHOTS_DIR, `${slug}-result.png`) });

      await page.getByTestId("portfolio-info-btn").click();
      await expect(page.getByTestId("portfolio-info-modal")).toBeVisible();
      await page.getByTestId("portfolio-fallback-toggle").click();
      await page.getByRole("button", { name: "Fechar regras e opções" }).click();
      await page.screenshot({ path: resolve(SHOTS_DIR, `${slug}-fallback.png`) });

      const ovMobile = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ovMobile).toBeLessThanOrEqual(0);

      const axeGame = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(axeGame.violations).toEqual([]);

      await page.setViewportSize({ width: 1440, height: 900 });
      const ovDesktop = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ovDesktop).toBeLessThanOrEqual(0);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${slug}-desktop-1440x900.png`) });

      const cspViolations = await readCspViolations(page);
      expect(cspViolations).toEqual([]);
      await ctx.close();

      (metrics.games as Record<string, unknown>)[slug] = {
        outcomeText,
        recordedFrames: fIdx,
        overflowMobile390: ovMobile,
        overflowDesktop1440: ovDesktop,
        axeViolations: axeGame.violations.length,
        cspViolations: cspViolations.length,
      };
    }

    writeFileSync(resolve(DOCS_DIR, "metrics-portfolio-10d1.json"), JSON.stringify(metrics, null, 2));
  });
});
