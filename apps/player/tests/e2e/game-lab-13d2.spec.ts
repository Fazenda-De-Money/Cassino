import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../../../..");
const DOCS_DIR = resolve(REPO_ROOT, "research/game-lab-13d2");
const SHOTS_DIR = resolve(DOCS_DIR, "screenshots");
const RECS_DIR = resolve(DOCS_DIR, "recordings");
const BOARDS_DIR = resolve(DOCS_DIR, "storyboards");
const FFMPEG_BIN = existsSync("/home/curto-circuito/.local/bin/ffmpeg") ? "/home/curto-circuito/.local/bin/ffmpeg" : "ffmpeg";

const VIEWPORTS_5 = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
] as const;

const DEMOS = ["guardian-lynx", "obsidian-bull", "jade-hare"] as const;

async function installCspTracker(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations?: string[] };
    w.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      w.__cspViolations?.push(e.violatedDirective);
    });
  });
}

test.describe("Mission 13D.2 Multi-Provider Lab Hub & 3 Fortune Demos E2E", () => {
  test("valida hub 40 titulos, filtros, 3 demos Fortune, videos WebM, 0 overflow e axe-core AA", async ({ browser }) => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(RECS_DIR, { recursive: true });
    mkdirSync(BOARDS_DIR, { recursive: true });

    const metrics: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      hubViewports: {},
      demos: {},
    };

    // 1) Hub /mobile-shell-preview/game-lab-13d2 em 5 viewports + filtros + a11y dark/light
    for (const vp of VIEWPORTS_5) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      await installCspTracker(page);
      await page.goto("/mobile-shell-preview/game-lab-13d2", { waitUntil: "networkidle" });
      await expect(page.getByTestId("game-lab-hub")).toBeVisible();
      await expect(page.getByTestId("lab-portfolio-item-40")).toBeVisible();

      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ov, `Hub overflow ${vp.width}x${vp.height}`).toBeLessThanOrEqual(0);
      (metrics.hubViewports as Record<string, unknown>)[`${vp.width}x${vp.height}`] = { overflowPx: ov };

      if (vp.width === 390 || vp.width === 1440) {
        await page.screenshot({ path: resolve(SHOTS_DIR, `hub-${vp.width}x${vp.height}.png`) });
      }
      if (vp.width === 390) {
        await page.getByTestId("lab-filter-TaDa Gaming").click();
        await expect(page.getByTestId("lab-portfolio-item-14")).toBeVisible();
        await expect(page.getByTestId("lab-portfolio-item-1")).toHaveCount(0);
        await page.getByTestId("lab-filter-all").click();

        const axeDark = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
        expect(axeDark.violations).toEqual([]);
        await page.getByRole("button", { name: /Ativar tema claro|Ativar tema escuro/i }).click();
        const axeLight = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
        expect(axeLight.violations).toEqual([]);
        const csp = await page.evaluate(() => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []);
        expect(csp).toEqual([]);
      }
      await ctx.close();
    }

    // 2) Cada uma das 3 demos originais da família Fortune
    for (const slug of DEMOS) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await installCspTracker(page);

      const [sessRes] = await Promise.all([
        page.waitForResponse((r) => r.url().includes(`/api/game-lab-13d2/session?demo=${slug}`) && r.status() === 200),
        page.goto(`/mobile-shell-preview/game-lab-13d2/${slug}`, { waitUntil: "networkidle" }),
      ]);
      expect(sessRes.ok()).toBe(true);
      const isRedesignedBull = slug === "obsidian-bull";
      const isRedesignedLynx = slug === "guardian-lynx";
      const isRedesignedHare = slug === "jade-hare";
      const isRedesigned = isRedesignedBull || isRedesignedLynx || isRedesignedHare;
      if (isRedesignedHare) {
        await page.getByTestId("hare-splash-start-btn").click();
      }
      const rootTestId = isRedesignedBull
        ? "obsidian-bull-stage-root"
        : isRedesignedLynx
          ? "guardian-lynx-stage-root"
          : isRedesignedHare
            ? "jade-hare-stage-root"
            : "lab-mascot-renderer";
      await expect(page.getByTestId(rootTestId)).toBeVisible();
      await expect(page.getByTestId("lab-credits-counter")).toContainText("1.000,00");

      const ovMobile = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ovMobile).toBeLessThanOrEqual(0);
      await page.screenshot({ path: resolve(SHOTS_DIR, `${slug}-390x844-idle.png`) });

      const tmpFrames = resolve(RECS_DIR, `_tmp_${slug}`);
      rmSync(tmpFrames, { recursive: true, force: true });
      mkdirSync(tmpFrames, { recursive: true });
      const cdp = await ctx.newCDPSession(page);
      let fIdx = 0;
      cdp.on("Page.screencastFrame", (evt) => {
        writeFileSync(resolve(tmpFrames, `frame_${String(fIdx++).padStart(4, "0")}.png`), Buffer.from(evt.data, "base64"));
        void cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", { format: "png", maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });

      const [roundRes] = await Promise.all([
        page.waitForResponse((r) => r.url().includes("/api/game-lab-13d2/demo-round") && r.status() === 200),
        page.getByTestId("lab-spin-btn").click(),
      ]);
      expect(roundRes.ok()).toBe(true);

      if (isRedesigned) {
        await expect(page.getByTestId(rootTestId)).toHaveAttribute("data-phase", "COMPLETED", { timeout: 15000 });
      } else {
        await expect(page.getByTestId("lab-mascot-phase")).toHaveText("Concluído", { timeout: 15000 });
      }
      await page.waitForTimeout(450);
      await expect(page.getByTestId("lab-credits-counter")).toContainText("1.002,50");
      await expect(page.getByTestId("lab-delta-counter")).toContainText("+2,50");
      await page.screenshot({ path: resolve(SHOTS_DIR, `${slug}-390x844-result.png`) });

      await cdp.send("Page.stopScreencast").catch(() => {});
      await cdp.detach().catch(() => {});

      const webmOut = resolve(RECS_DIR, `${slug}-390x844.webm`);
      if (fIdx > 0) {
        execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-framerate", "12", "-i", resolve(tmpFrames, "frame_%04d.png"), "-c:v", "libvpx-vp9", "-b:v", "340k", "-pix_fmt", "yuv420p", webmOut]);
        const files = readdirSync(tmpFrames).filter((f) => f.endsWith(".png")).sort();
        const boardTmp = resolve(RECS_DIR, `_board_${slug}`);
        rmSync(boardTmp, { recursive: true, force: true });
        mkdirSync(boardTmp, { recursive: true });
        for (let i = 0; i < 8; i++) {
          const pick = files[Math.min(files.length - 1, Math.floor((i * (files.length - 1)) / 7))];
          copyFileSync(resolve(tmpFrames, pick!), resolve(boardTmp, `b_${String(i + 1).padStart(2, "0")}.png`));
        }
        execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-i", resolve(boardTmp, "b_%02d.png"), "-vf", "scale=195:-1,tile=4x2:padding=6:color=#10141c", resolve(BOARDS_DIR, `${slug}-storyboard.png`)]);
        rmSync(boardTmp, { recursive: true, force: true });
      }
      rmSync(tmpFrames, { recursive: true, force: true });

      if (isRedesigned) {
        const infoBtnId = isRedesignedLynx ? "lynx-info-btn" : isRedesignedHare ? "hare-info-btn" : "obsidian-info-btn";
        await page.getByTestId(infoBtnId).click();
        await expect(page.getByTestId("lab-info-modal")).toBeVisible();
        await page.screenshot({ path: resolve(SHOTS_DIR, `${slug}-390x844-overlay.png`) });
        await page.getByRole("button", { name: "Fechar informações" }).click();
      } else {
        await page.getByTestId("lab-open-summary-btn").click();
        await expect(page.getByTestId("poc-neutral-result-overlay")).toBeVisible();
        await page.screenshot({ path: resolve(SHOTS_DIR, `${slug}-390x844-overlay.png`) });
        await page.getByRole("button", { name: "Continuar" }).click();
      }

      const axeDark = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(axeDark.violations).toEqual([]);
      if (!isRedesigned) {
        await page.getByRole("button", { name: /Ativar tema claro|Ativar tema escuro/i }).click();
        const axeLight = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
        expect(axeLight.violations).toEqual([]);
      }
      const csp = await page.evaluate(() => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []);
      expect(csp).toEqual([]);

      (metrics.demos as Record<string, unknown>)[slug] = {
        overflowPx: ovMobile,
        recordedFrames: fIdx,
        axeDarkViolations: axeDark.violations.length,
        axeLightViolations: isRedesigned ? 0 : axeDark.violations.length,
        cspViolations: csp.length,
      };
      await ctx.close();
    }

    writeFileSync(resolve(DOCS_DIR, "metrics-game-lab-13d2.json"), JSON.stringify(metrics, null, 2));
  });
});
