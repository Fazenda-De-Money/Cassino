import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../../../..");
const DOCS_DIR = resolve(REPO_ROOT, "research/game-lab-13d3");
const SHOTS_DIR = resolve(DOCS_DIR, "screenshots");
const RECS_DIR = resolve(DOCS_DIR, "recordings");
const BOARDS_DIR = resolve(DOCS_DIR, "storyboards");
const FFMPEG_BIN = existsSync("/home/curto-circuito/.local/bin/ffmpeg") ? "/home/curto-circuito/.local/bin/ffmpeg" : "ffmpeg";
const FFPROBE_BIN = existsSync("/home/curto-circuito/.local/bin/ffprobe") ? "/home/curto-circuito/.local/bin/ffprobe" : "ffprobe";

const VIEWPORTS_4 = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 1440, height: 900 },
] as const;

const FORBIDDEN_STRINGS = [
  "DOUBLE_CHERRY",
  "CHERRY | LEMON | CHERRY",
  "Condição atendida",
  "Combinação confirmada",
  "Cenário 1/2",
  "Três rolos WebGL prontos",
];

async function installCspAndErrorTrackers(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations?: string[] };
    w.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      w.__cspViolations?.push(e.violatedDirective);
    });
  });
}

test.describe("Mission 13D.3 Touro Obsidiana 3-4-3 Multi-Resolucao, Video e QA", () => {
  test("valida 4 resolucoes, 6 estados, animacao continua, WebGL, a11y e video WebM", async ({ browser }) => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(RECS_DIR, { recursive: true });
    mkdirSync(BOARDS_DIR, { recursive: true });

    const metrics: Record<string, unknown> = {
      capturedAtIso: new Date().toISOString(),
      viewports: {},
    };

    for (const vp of VIEWPORTS_4) {
      const tag = `${vp.width}x${vp.height}`;
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const consoleErrors: string[] = [];
      page.on("pageerror", (err) => consoleErrors.push(err.message));
      page.on("response", (res) => {
        if (res.status() >= 400 && !res.url().endsWith("/favicon.ico")) {
          consoleErrors.push(`HTTP ${res.status()} ${res.url()}`);
        }
      });
      page.on("console", (msg) => {
        const loc = msg.location().url ?? "";
        if (msg.type() === "error" && !loc.endsWith("/favicon.ico")) {
          consoleErrors.push(msg.text());
        }
      });
      await installCspAndErrorTrackers(page);

      const [sessRes] = await Promise.all([
        page.waitForResponse((r) => r.url().includes("/api/game-lab-13d2/session?demo=obsidian-bull") && r.status() === 200),
        page.goto("/mobile-shell-preview/game-lab-13d2/obsidian-bull", { waitUntil: "networkidle" }),
      ]);
      expect(sessRes.ok()).toBe(true);
      await expect(page.getByTestId("obsidian-pixi-canvas")).toBeVisible({ timeout: 12000 });

      const ov = await page.evaluate(() => ({
        x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        y: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      }));
      expect(ov.x, `Overflow X em ${tag}`).toBeLessThanOrEqual(0);
      expect(ov.y, `Overflow Y em ${tag}`).toBeLessThanOrEqual(0);

      const visibleText = await page.getByTestId("obsidian-bull-stage-root").innerText();
      for (const bad of FORBIDDEN_STRINGS) {
        expect(visibleText, `String proibida (${bad}) em ${tag}`).not.toContain(bad);
      }

      await page.waitForTimeout(280);
      await page.screenshot({ path: resolve(SHOTS_DIR, `obsidian-bull-c-${tag}-1-initial.png`) });

      let idleCheck: Record<string, unknown> | undefined;
      if (tag === "390x844") {
        await page.screenshot({ path: resolve(SHOTS_DIR, `obsidian-bull-c-${tag}-2-idle-a.png`) });
        const mA = await page.evaluate(() => (window as unknown as { __obsidianBullMetrics?: Record<string, unknown> }).__obsidianBullMetrics);
        await page.waitForTimeout(950);
        await page.screenshot({ path: resolve(SHOTS_DIR, `obsidian-bull-c-${tag}-2-idle-b.png`) });
        const mB = await page.evaluate(() => (window as unknown as { __obsidianBullMetrics?: Record<string, unknown> }).__obsidianBullMetrics);
        expect(Number(mB?.drawFrames ?? 0)).toBeGreaterThan(Number(mA?.drawFrames ?? 0) + 10);
        idleCheck = { frameA: mA, frameB: mB };
      }

      // Grava vídeo contínuo e estados de movimento na resolução canônica 390x844
      let cdp: Awaited<ReturnType<typeof ctx.newCDPSession>> | null = null;
      const tmpFrames = resolve(RECS_DIR, "_tmp_frames");
      let fIdx = 0;
      if (tag === "390x844") {
        rmSync(tmpFrames, { recursive: true, force: true });
        mkdirSync(tmpFrames, { recursive: true });
        cdp = await ctx.newCDPSession(page);
        cdp.on("Page.screencastFrame", (evt) => {
          writeFileSync(resolve(tmpFrames, `frame_${String(fIdx++).padStart(4, "0")}.png`), Buffer.from(evt.data, "base64"));
          void cdp?.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
        });
        await cdp.send("Page.startScreencast", { format: "png", maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });
      }

      const [roundRes] = await Promise.all([
        page.waitForResponse((r) => r.url().includes("/api/game-lab-13d2/demo-round") && r.status() === 200),
        page.getByTestId("lab-spin-btn").click(),
      ]);
      expect(roundRes.ok()).toBe(true);

      if (tag === "390x844") {
        await page.waitForTimeout(200);
        await page.screenshot({ path: resolve(SHOTS_DIR, `obsidian-bull-c-${tag}-3-motion-character.png`) });
        await page.waitForTimeout(380);
        await page.screenshot({ path: resolve(SHOTS_DIR, `obsidian-bull-c-${tag}-4-reels-spinning.png`) });
      }

      await expect(page.getByTestId("obsidian-bull-stage-root")).toHaveAttribute("data-phase", "COMPLETED", { timeout: 15000 });
      await page.waitForTimeout(450);
      await expect(page.getByTestId("lab-credits-counter")).toContainText("1.002,50");
      await expect(page.getByTestId("lab-delta-counter")).toContainText("+2,50");
      await page.screenshot({ path: resolve(SHOTS_DIR, `obsidian-bull-c-${tag}-5-result.png`) });

      const runtimeMetrics = await page.evaluate(() => (window as unknown as { __obsidianBullMetrics?: Record<string, unknown> }).__obsidianBullMetrics);

      if (tag === "390x844" || tag === "1440x900") {
        await page.getByTestId("obsidian-info-btn").click();
        await expect(page.getByTestId("lab-info-modal")).toBeVisible();
        await page.waitForTimeout(200);
        await page.screenshot({ path: resolve(SHOTS_DIR, `obsidian-bull-c-${tag}-6-info-modal.png`) });
        const axeModal = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
        expect(axeModal.violations).toEqual([]);
        if (tag === "390x844") {
          await page.getByTestId("lab-fallback-toggle").click();
          await expect(page.getByTestId("obsidian-svg-fallback")).toBeVisible();
          await page.getByTestId("lab-fallback-toggle").click();
          await expect(page.getByTestId("obsidian-pixi-canvas")).toBeVisible();
        }
        await page.getByRole("button", { name: "Fechar informações" }).click();
      }

      if (cdp && tag === "390x844") {
        await cdp.send("Page.stopScreencast").catch(() => {});
        await cdp.detach().catch(() => {});
        if (fIdx > 0) {
          const webmOut = resolve(RECS_DIR, "obsidian-bull-13d3-390x844.webm");
          execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-framerate", "14", "-i", resolve(tmpFrames, "frame_%04d.png"), "-c:v", "libvpx-vp9", "-b:v", "420k", "-pix_fmt", "yuv420p", webmOut]);
          const probeRaw = execFileSync(FFPROBE_BIN, ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", webmOut], { encoding: "utf8" });
          writeFileSync(resolve(RECS_DIR, "ffprobe-obsidian-bull-13d3.json"), probeRaw);

          const files = readdirSync(tmpFrames).filter((f) => f.endsWith(".png")).sort();
          const boardTmp = resolve(RECS_DIR, "_tmp_board");
          rmSync(boardTmp, { recursive: true, force: true });
          mkdirSync(boardTmp, { recursive: true });
          for (let i = 0; i < 8; i++) {
            const pick = files[Math.min(files.length - 1, Math.floor((i * (files.length - 1)) / 7))];
            copyFileSync(resolve(tmpFrames, pick!), resolve(boardTmp, `b_${String(i + 1).padStart(2, "0")}.png`));
          }
          execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-i", resolve(boardTmp, "b_%02d.png"), "-vf", "scale=195:-1,tile=4x2:padding=6:color=#0b100d", resolve(BOARDS_DIR, "obsidian-bull-13d3-storyboard.png")]);
          rmSync(boardTmp, { recursive: true, force: true });
        }
        rmSync(tmpFrames, { recursive: true, force: true });
      }

      const axeMain = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(axeMain.violations).toEqual([]);
      const csp = await page.evaluate(() => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []);
      expect(csp).toEqual([]);
      expect(consoleErrors).toEqual([]);

      (metrics.viewports as Record<string, unknown>)[tag] = {
        overflowX: ov.x,
        overflowY: ov.y,
        axeViolations: axeMain.violations.length,
        cspViolations: csp.length,
        consoleErrors: consoleErrors.length,
        recordedFrames: tag === "390x844" ? fIdx : undefined,
        idleCheck,
        runtimeMetrics,
      };
      await ctx.close();
    }

    writeFileSync(resolve(DOCS_DIR, "metrics-obsidian-bull-13d3.json"), JSON.stringify(metrics, null, 2));
  });
});
