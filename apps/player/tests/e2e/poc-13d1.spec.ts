import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../../../..");
const DOCS_DIR = resolve(REPO_ROOT, "research/game-frontend/fortune-tiger/fullstack-13d1");
const SHOTS_DIR = resolve(DOCS_DIR, "screenshots");
const DEMOS_DIR = resolve(DOCS_DIR, "recordings");
const BOARDS_DIR = resolve(DOCS_DIR, "storyboards");
const FFMPEG_BIN = existsSync("/home/curto-circuito/.local/bin/ffmpeg") ? "/home/curto-circuito/.local/bin/ffmpeg" : "ffmpeg";

const VIEWPORTS_5 = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
] as const;

async function installCspTracker(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations?: string[] };
    w.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      w.__cspViolations?.push(e.violatedDirective);
    });
  });
}

test.describe("Mission 13D.1 Executable PoC E2E, Backend Fixtures, Counter & Mascot", () => {
  test("valida sessao sintetica, giro manual, contador FCRED, overlay, 5 viewports, a11y e video", async ({ browser }) => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(DEMOS_DIR, { recursive: true });
    mkdirSync(BOARDS_DIR, { recursive: true });

    const metrics: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      viewports: {},
    };

    // 1) Valida 5 viewports idle + 0 overflow
    for (const vp of VIEWPORTS_5) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const [sessRes] = await Promise.all([
        page.waitForResponse((r) => r.url().includes("/api/poc-13d1/session") && r.status() === 200),
        page.goto("/mobile-shell-preview/poc-13d1", { waitUntil: "networkidle" }),
      ]);
      expect(sessRes.ok()).toBe(true);
      await expect(page.getByTestId("poc-emerald-mascot")).toBeVisible();
      await expect(page.getByTestId("poc-credits-counter")).toContainText("1.000,00");

      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ov, `Overflow ${vp.width}x${vp.height}`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: resolve(SHOTS_DIR, `poc-13d1-${vp.width}x${vp.height}-idle.png`) });
      (metrics.viewports as Record<string, unknown>)[`${vp.width}x${vp.height}`] = { overflowPx: ov };
      await ctx.close();
    }

    // 2) Ciclo completo 390x844 com gravação CDP -> FFmpeg, counter, overlay neutro, fallback & axe-core AA
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await installCspTracker(page);
    await page.goto("/mobile-shell-preview/poc-13d1", { waitUntil: "networkidle" });

    const tmpFrames = resolve(DEMOS_DIR, "_tmp_poc");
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
      page.waitForResponse((r) => r.url().includes("/api/poc-13d1/demo-round") && r.status() === 200),
      page.getByTestId("poc-spin-btn").click(),
    ]);
    expect(roundRes.ok()).toBe(true);
    await page.waitForTimeout(420);
    await page.screenshot({ path: resolve(SHOTS_DIR, "poc-13d1-390x844-playing.png") });

    await expect(page.getByTestId("poc-mascot-phase")).toHaveText("Concluído", { timeout: 15000 });
    await page.waitForTimeout(500);
    await expect(page.getByTestId("poc-credits-counter")).toContainText("1.002,50");
    await expect(page.getByTestId("poc-delta-counter")).toContainText("+2,50");
    await page.screenshot({ path: resolve(SHOTS_DIR, "poc-13d1-390x844-result.png") });

    await cdp.send("Page.stopScreencast").catch(() => {});
    await cdp.detach().catch(() => {});

    const webmOut = resolve(DEMOS_DIR, "poc-13d1-390x844.webm");
    if (fIdx > 0) {
      execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-framerate", "12", "-i", resolve(tmpFrames, "frame_%04d.png"), "-c:v", "libvpx-vp9", "-b:v", "340k", "-pix_fmt", "yuv420p", webmOut]);
      const files = readdirSync(tmpFrames).filter((f) => f.endsWith(".png")).sort();
      const boardTmp = resolve(DEMOS_DIR, "_tmp_board");
      mkdirSync(boardTmp, { recursive: true });
      for (let i = 0; i < 8; i++) {
        const pick = files[Math.min(files.length - 1, Math.floor((i * (files.length - 1)) / 7))];
        copyFileSync(resolve(tmpFrames, pick!), resolve(boardTmp, `b_${String(i + 1).padStart(2, "0")}.png`));
      }
      execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-i", resolve(boardTmp, "b_%02d.png"), "-vf", "scale=195:-1,tile=4x2:padding=6:color=#10141c", resolve(BOARDS_DIR, "poc-13d1-storyboard.png")]);
      rmSync(boardTmp, { recursive: true, force: true });
    }
    rmSync(tmpFrames, { recursive: true, force: true });

    // Overlay neutro + axe-core dark/light + fallback SVG
    await page.getByTestId("poc-open-summary-btn").click();
    await expect(page.getByTestId("poc-neutral-result-overlay")).toBeVisible();
    await page.screenshot({ path: resolve(SHOTS_DIR, "poc-13d1-390x844-overlay.png") });
    await page.getByRole("button", { name: "Continuar" }).click();

    const axeDark = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeDark.violations).toEqual([]);

    await page.getByTestId("poc-info-btn").click();
    await page.screenshot({ path: resolve(SHOTS_DIR, "poc-13d1-390x844-info-modal.png") });
    await page.getByTestId("poc-fallback-toggle").click();
    await page.getByRole("button", { name: "Fechar regras e diagnóstico" }).click();
    await page.screenshot({ path: resolve(SHOTS_DIR, "poc-13d1-390x844-fallback.png") });

    await page.getByRole("button", { name: /Ativar tema claro|Ativar tema escuro/i }).click();
    const axeLight = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeLight.violations).toEqual([]);

    const csp = await page.evaluate(() => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []);
    expect(csp).toEqual([]);

    metrics.e2e = {
      recordedFrames: fIdx,
      creditsAfter: await page.getByTestId("poc-credits-counter").innerText(),
      deltaAfter: await page.getByTestId("poc-delta-counter").innerText(),
      axeDarkViolations: axeDark.violations.length,
      axeLightViolations: axeLight.violations.length,
      cspViolations: csp.length,
    };

    await ctx.close();
    writeFileSync(resolve(DOCS_DIR, "metrics-poc-13d1.json"), JSON.stringify(metrics, null, 2));
  });
});
