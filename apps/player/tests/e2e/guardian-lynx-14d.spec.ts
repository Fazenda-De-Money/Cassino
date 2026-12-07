import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../../../..");
const OUT_DIR = resolve(REPO_ROOT, "research/game-lab-14d-lynx");
const SHOTS_DIR = resolve(OUT_DIR, "screenshots");
const RECS_DIR = resolve(OUT_DIR, "recordings");
const BOARDS_DIR = resolve(OUT_DIR, "storyboards");
const FFMPEG_BIN = existsSync("/home/curto-circuito/.local/bin/ffmpeg")
  ? "/home/curto-circuito/.local/bin/ffmpeg"
  : "ffmpeg";
const FFPROBE_BIN = existsSync("/home/curto-circuito/.local/bin/ffprobe")
  ? "/home/curto-circuito/.local/bin/ffprobe"
  : "ffprobe";

const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 1440, height: 900 },
] as const;

const FORBIDDEN_VISIBLE = [
  "DOUBLE_CHERRY",
  "CHERRY | LEMON | CHERRY",
  "Condição atendida",
  "Combinação confirmada",
  "Cenário 1/2",
  "Três rolos WebGL prontos",
];

function compactProbe(webmPath: string) {
  const raw = execFileSync(FFPROBE_BIN, [
    "-v",
    "error",
    "-show_entries",
    "format=duration,size,bit_rate:stream=codec_name,width,height,pix_fmt,r_frame_rate",
    "-of",
    "json",
    webmPath,
  ]).toString();
  const parsed = JSON.parse(raw) as {
    streams?: { codec_name?: string; width?: number; height?: number; pix_fmt?: string; r_frame_rate?: string }[];
    format?: { duration?: string; size?: string; bit_rate?: string };
  };
  const st = parsed.streams?.[0] ?? {};
  const fmt = parsed.format ?? {};
  return {
    codec: st.codec_name ?? "unknown",
    width: st.width ?? 0,
    height: st.height ?? 0,
    pix_fmt: st.pix_fmt ?? "unknown",
    r_frame_rate: st.r_frame_rate ?? "unknown",
    duration_sec: Number(Number(fmt.duration ?? 0).toFixed(2)),
    size_bytes: Number(fmt.size ?? statSync(webmPath).size),
    bit_rate: Number(fmt.bit_rate ?? 0),
  };
}

test.describe("Mission 14D Guardiao Lince Esmeralda 3x3 E2E", () => {
  test("valida 4 viewports, rig 14D.2, 6 estados, a11y, WebM e 0 erros", async ({ browser }) => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(RECS_DIR, { recursive: true });
    mkdirSync(BOARDS_DIR, { recursive: true });

    const viewportMetrics: Record<string, unknown> = {};
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const consoleErrors: string[] = [];
      const httpErrors: string[] = [];

      await page.addInitScript(() => {
        const w = window as unknown as { __cspViolations?: string[] };
        w.__cspViolations = [];
        document.addEventListener("securitypolicyviolation", (e) => w.__cspViolations?.push(e.violatedDirective));
      });
      page.on("console", (msg) => {
        if (msg.type() === "error" && !msg.location().url.endsWith("/favicon.ico")) {
          consoleErrors.push(msg.text());
        }
      });
      page.on("response", (res) => {
        if (res.status() >= 400 && !res.url().endsWith("/favicon.ico")) {
          httpErrors.push(`${res.status()} ${res.url()}`);
        }
      });

      await page.goto("/mobile-shell-preview/game-lab-13d2/guardian-lynx", { waitUntil: "networkidle" });
      await expect(page.getByTestId("guardian-lynx-stage-root")).toBeVisible();
      await page.waitForSelector("[data-testid='guardian-lynx-pixi-canvas']", { timeout: 10000 });
      await page.waitForTimeout(350);

      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflowPx, `Overflow ${vp.width}x${vp.height}`).toBeLessThanOrEqual(0);
      expect(consoleErrors).toEqual([]);
      expect(httpErrors).toEqual([]);

      const csp = await page.evaluate(
        () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
      );
      expect(csp).toEqual([]);

      await page.screenshot({ path: resolve(SHOTS_DIR, `lynx-${vp.width}x${vp.height}.png`) });
      viewportMetrics[`${vp.width}x${vp.height}`] = { overflowPx };
      await ctx.close();
    }

    // Fluxo completo 6 estados + gravação WebM em 390x844
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      const w = window as unknown as { __cspViolations?: string[] };
      w.__cspViolations = [];
      document.addEventListener("securitypolicyviolation", (e) => w.__cspViolations?.push(e.violatedDirective));
    });
    await page.goto("/mobile-shell-preview/game-lab-13d2/guardian-lynx", { waitUntil: "networkidle" });
    await page.waitForSelector("[data-testid='guardian-lynx-pixi-canvas']", { timeout: 10000 });
    await page.waitForTimeout(450);

    const visibleText = await page.getByTestId("guardian-lynx-stage-root").innerText();
    for (const bad of FORBIDDEN_VISIBLE) {
      expect(visibleText).not.toContain(bad);
    }

    // Estado 1: Idle com rig respirando/piscando no topo
    await page.screenshot({ path: resolve(SHOTS_DIR, "01-idle.png") });
    const idleMetrics = await page.evaluate(
      () => (window as unknown as { __guardianLynxMetrics?: unknown }).__guardianLynxMetrics,
    );

    const tmpFrames = resolve(RECS_DIR, "_tmp_frames");
    rmSync(tmpFrames, { recursive: true, force: true });
    mkdirSync(tmpFrames, { recursive: true });
    const cdp = await ctx.newCDPSession(page);
    let fIdx = 0;
    cdp.on("Page.screencastFrame", (evt) => {
      writeFileSync(resolve(tmpFrames, `frame_${String(fIdx++).padStart(4, "0")}.png`), Buffer.from(evt.data, "base64"));
      void cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "png", maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });

    // Estado 2: Disparo manual -> Gesto + Rolos 3×3 girando
    await page.getByTestId("lab-spin-btn").click();
    await page.waitForTimeout(420);
    await page.screenshot({ path: resolve(SHOTS_DIR, "02-spinning-gesture.png") });
    const spinMetrics = await page.evaluate(
      () => (window as unknown as { __guardianLynxMetrics?: unknown }).__guardianLynxMetrics,
    );

    // Estado 3: Resultado positivo com Transformação Solar + halo grade cheia
    await expect(page.getByTestId("guardian-lynx-stage-root")).toHaveAttribute("data-phase", "COMPLETED", { timeout: 15000 });
    await page.waitForTimeout(1100);
    await expect(page.getByTestId("lab-credits-counter")).toContainText("1.002,50");
    await expect(page.getByTestId("lab-delta-counter")).toContainText("+2,50");
    await page.screenshot({ path: resolve(SHOTS_DIR, "03-result-solar-win.png") });
    const winMetrics = await page.evaluate(
      () => (window as unknown as { __guardianLynxMetrics?: { materialGoldMix?: number } }).__guardianLynxMetrics,
    );
    expect(winMetrics?.materialGoldMix ?? 0).toBeGreaterThan(0.8);

    // Estado 4: Alterna para cenário neutro (sem combinação) e gira
    await page.getByTestId("lab-scenario-btn").click();
    await page.getByTestId("lab-spin-btn").click();
    await expect(page.getByTestId("guardian-lynx-stage-root")).toHaveAttribute("data-phase", "COMPLETED", { timeout: 15000 });
    await page.waitForTimeout(750);
    await page.screenshot({ path: resolve(SHOTS_DIR, "04-result-neutral-nonwin.png") });

    await cdp.send("Page.stopScreencast").catch(() => {});
    await cdp.detach().catch(() => {});

    const webmOut = resolve(RECS_DIR, "guardian-lynx-390x844.webm");
    if (fIdx > 0) {
      execFileSync(FFMPEG_BIN, [
        "-y",
        "-v",
        "error",
        "-framerate",
        "12",
        "-i",
        resolve(tmpFrames, "frame_%04d.png"),
        "-c:v",
        "libvpx-vp9",
        "-b:v",
        "380k",
        "-pix_fmt",
        "yuv420p",
        webmOut,
      ]);
      const files = readdirSync(tmpFrames).filter((f) => f.endsWith(".png")).sort();
      const boardTmp = resolve(RECS_DIR, "_board_tmp");
      rmSync(boardTmp, { recursive: true, force: true });
      mkdirSync(boardTmp, { recursive: true });
      for (let i = 0; i < 8; i++) {
        const pick = files[Math.min(files.length - 1, Math.floor((i * (files.length - 1)) / 7))];
        copyFileSync(resolve(tmpFrames, pick!), resolve(boardTmp, `b_${String(i + 1).padStart(2, "0")}.png`));
      }
      execFileSync(FFMPEG_BIN, [
        "-y",
        "-v",
        "error",
        "-i",
        resolve(boardTmp, "b_%02d.png"),
        "-vf",
        "scale=195:-1,tile=4x2:padding=6:color=#140507",
        resolve(BOARDS_DIR, "storyboard-4x2.png"),
      ]);
      rmSync(boardTmp, { recursive: true, force: true });
    }
    rmSync(tmpFrames, { recursive: true, force: true });

    // Estado 5: Overlay temático neutro (reaproveitado da 14D.2)
    await page.getByTestId("lynx-summary-btn").click();
    await expect(page.getByTestId("neutral-result-overlay-14d2")).toBeVisible();
    await page.screenshot({ path: resolve(SHOTS_DIR, "05-neutral-overlay.png") });
    await page.getByTestId("neutral-overlay-confirm-btn").click();

    // Estado 6: Modal Info + Alternar para Fallback SVG
    await page.getByTestId("lynx-info-btn").click();
    await expect(page.getByTestId("lab-info-modal")).toBeVisible();
    await page.screenshot({ path: resolve(SHOTS_DIR, "06-info-modal.png") });
    await page.getByTestId("lab-fallback-toggle").click();
    await page.getByRole("button", { name: "Fechar informações" }).click();
    await expect(page.getByTestId("guardian-lynx-svg-fallback")).toBeVisible();
    await page.screenshot({ path: resolve(SHOTS_DIR, "07-svg-fallback.png") });
    // Volta ao modo normal antes da saída
    await page.getByTestId("lynx-info-btn").click();
    await page.getByTestId("lab-fallback-toggle").click();
    await page.getByRole("button", { name: "Fechar informações" }).click();

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations).toEqual([]);

    const videoProbe = existsSync(webmOut) ? compactProbe(webmOut) : null;
    writeFileSync(
      resolve(OUT_DIR, "metrics-guardian-lynx-14d.json"),
      JSON.stringify(
        {
          capturedAtIso: new Date().toISOString(),
          viewports: viewportMetrics,
          recordedFrames: fIdx,
          axeViolations: axe.violations.length,
          runtimeMetrics: {
            idle: idleMetrics,
            spin: spinMetrics,
            win: winMetrics,
          },
          videoProbe,
        },
        null,
        2,
      ),
    );
    await ctx.close();
  });
});
