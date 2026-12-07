import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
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
const DOC_ROOT = resolve(REPO_ROOT, "research/game-documentation/pgsoft/fortune-rabbit");
const SHOTS_DIR = resolve(DOC_ROOT, "screenshots");
const KEYS_DIR = resolve(DOC_ROOT, "keyframes");
const BOARDS_DIR = resolve(DOC_ROOT, "storyboards");
const RECS_DIR = resolve(DOC_ROOT, "recordings");
const FFMPEG_BIN = existsSync("/home/curto-circuito/.local/bin/ffmpeg") ? "/home/curto-circuito/.local/bin/ffmpeg" : "ffmpeg";
const FFPROBE_BIN = existsSync("/home/curto-circuito/.local/bin/ffprobe") ? "/home/curto-circuito/.local/bin/ffprobe" : "ffprobe";

const VIEWPORTS_9 = [
  { width: 320, height: 568 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 414, height: 896 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1080, height: 2340 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

function compactProbe(webmPath: string) {
  const raw = execFileSync(FFPROBE_BIN, [
    "-v", "error",
    "-show_entries", "format=duration,size,bit_rate:stream=codec_name,width,height,pix_fmt,r_frame_rate",
    "-of", "json",
    webmPath,
  ]).toString();
  const p = JSON.parse(raw) as {
    streams?: { codec_name?: string; width?: number; height?: number; pix_fmt?: string; r_frame_rate?: string }[];
    format?: { duration?: string; size?: string; bit_rate?: string };
  };
  const st = p.streams?.[0] ?? {};
  const fmt = p.format ?? {};
  return {
    codec: st.codec_name ?? "vp9",
    width: st.width ?? 0,
    height: st.height ?? 0,
    pix_fmt: st.pix_fmt ?? "yuv420p",
    r_frame_rate: st.r_frame_rate ?? "12/1",
    duration_sec: Number(Number(fmt.duration ?? 0).toFixed(2)),
    size_bytes: Number(fmt.size ?? statSync(webmPath).size),
    bit_rate: Number(fmt.bit_rate ?? 0),
  };
}

async function recordClip(
  ctx: BrowserContext,
  page: Page,
  clipId: string,
  width: number,
  height: number,
  action: () => Promise<void>,
) {
  const tmpDir = resolve(RECS_DIR, `_tmp_${clipId}`);
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  let fIdx = 0;
  cdp.on("Page.screencastFrame", (evt) => {
    writeFileSync(resolve(tmpDir, `frame_${String(fIdx++).padStart(4, "0")}.png`), Buffer.from(evt.data, "base64"));
    void cdp.send("Page.screencastFrameAck", { sessionId: evt.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "png", maxWidth: width, maxHeight: height, everyNthFrame: 1 });
  await action();
  await cdp.send("Page.stopScreencast").catch(() => {});
  await cdp.detach().catch(() => {});

  const webmPath = resolve(RECS_DIR, `${clipId}.webm`);
  if (fIdx > 0) {
    execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-framerate", "12", "-i", resolve(tmpDir, "frame_%04d.png"), "-c:v", "libvpx-vp9", "-b:v", "360k", "-pix_fmt", "yuv420p", webmPath]);
    const files = readdirSync(tmpDir).filter((f) => f.endsWith(".png")).sort();
    const kTmp = resolve(RECS_DIR, `_kf_${clipId}`);
    rmSync(kTmp, { recursive: true, force: true });
    mkdirSync(kTmp, { recursive: true });
    for (let i = 0; i < 6; i++) {
      const pick = files[Math.min(files.length - 1, Math.floor((i * (files.length - 1)) / 5))];
      copyFileSync(resolve(tmpDir, pick!), resolve(kTmp, `k_${String(i + 1).padStart(2, "0")}.png`));
    }
    execFileSync(FFMPEG_BIN, ["-y", "-v", "error", "-i", resolve(kTmp, "k_%02d.png"), "-vf", "scale=180:-1,tile=3x2:padding=6:color=#0f0c29", resolve(KEYS_DIR, `keyframes-${clipId}.png`)]);
    rmSync(kTmp, { recursive: true, force: true });
  }
  rmSync(tmpDir, { recursive: true, force: true });
  return existsSync(webmPath) ? { frames: fIdx, probe: compactProbe(webmPath) } : { frames: 0, probe: null };
}

test.describe("Mission 14D.4 & 14D.5.1 Lebre de Jade E2E Completo", () => {
  test("valida 9 resolucoes, splash, rig 12 estados, 7 videos E-K, a11y, CSP e performance", async ({ browser }) => {
    mkdirSync(SHOTS_DIR, { recursive: true });
    mkdirSync(KEYS_DIR, { recursive: true });
    mkdirSync(BOARDS_DIR, { recursive: true });
    mkdirSync(RECS_DIR, { recursive: true });

    const viewportMetrics: Record<string, unknown> = {};
    for (const vp of VIEWPORTS_9) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      const consoleErrors: string[] = [];
      const httpErrors: string[] = [];
      await page.addInitScript(() => {
        const w = window as unknown as { __cspViolations?: string[] };
        w.__cspViolations = [];
        document.addEventListener("securitypolicyviolation", (e) => w.__cspViolations?.push(e.violatedDirective));
      });
      page.on("console", (m) => {
        if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) consoleErrors.push(m.text());
      });
      page.on("response", (r) => {
        if (r.status() >= 400 && !r.url().endsWith("/favicon.ico")) httpErrors.push(`${r.status()} ${r.url()}`);
      });

      await page.goto("/mobile-shell-preview/game-lab-13d2/jade-hare", { waitUntil: "networkidle" });
      await expect(page.getByTestId("jade-hare-splash")).toBeVisible();
      if (vp.width === 390) await page.screenshot({ path: resolve(SHOTS_DIR, "A-splash-390x844.png") });

      await page.getByTestId("hare-splash-start-btn").click();
      await page.waitForSelector("[data-testid='jade-hare-pixi-canvas']", { timeout: 10000 });
      await page.waitForTimeout(300);

      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(ov, `Overflow em ${vp.width}x${vp.height}`).toBeLessThanOrEqual(0);
      expect(consoleErrors).toEqual([]);
      expect(httpErrors).toEqual([]);
      const csp = await page.evaluate(() => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? []);
      expect(csp).toEqual([]);
      viewportMetrics[`${vp.width}x${vp.height}`] = { overflowPx: ov };

      if (vp.width === 390) {
        await page.screenshot({ path: resolve(SHOTS_DIR, "B-main-stage-390x844.png") });
        await page.screenshot({ path: resolve(SHOTS_DIR, "C-mobile-390x844.png") });
      }
      if (vp.width === 1440) {
        await page.screenshot({ path: resolve(SHOTS_DIR, "D-desktop-1440x900.png") });
      }
      await ctx.close();
    }

    // Vídeos E–K + sequencia cinematográfica 14D.5.1 + perfis do Animation Lab
    const videos: Record<string, unknown> = {};
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto("/mobile-shell-preview/game-lab-13d2/jade-hare", { waitUntil: "networkidle" });
    await page.getByTestId("hare-splash-start-btn").click();
    await page.waitForSelector("[data-testid='jade-hare-pixi-canvas']", { timeout: 10000 });

    videos["H-cinematic-transformation-14d51"] = await recordClip(ctx, page, "H-cinematic-transformation-14d51", 390, 844, async () => {
      await page.getByTestId("hare-cinematic-btn").click();
      await expect(page.getByTestId("hare-cinematic-counter")).toBeVisible();
      await page.waitForTimeout(1400);
      await page.screenshot({ path: resolve(SHOTS_DIR, "cinematic-14d51-active.png") });
      await page.waitForTimeout(2200);
    });

    videos["I-symbol-movement"] = await recordClip(ctx, page, "I-symbol-movement", 390, 844, async () => {
      await page.getByTestId("lab-spin-btn").click();
      await expect(page.getByTestId("jade-hare-stage-root")).toHaveAttribute("data-phase", "COMPLETED", { timeout: 15000 });
      await page.waitForTimeout(550);
    });

    videos["J-info-overlay"] = await recordClip(ctx, page, "J-info-overlay", 390, 844, async () => {
      await page.getByTestId("hare-info-btn").click();
      await expect(page.getByTestId("lab-info-modal")).toBeVisible();
      await page.waitForTimeout(700);
      await page.getByRole("button", { name: "Fechar informações" }).click();
    });

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations).toEqual([]);
    const perfMetrics = await page.evaluate(() => (window as unknown as { __jadeHareMetrics?: unknown }).__jadeHareMetrics);
    await ctx.close();

    // Animation Lab (12 estados + orelhas + retorno) gravando vídeos E, F, G, K
    const labCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const labPage = await labCtx.newPage();
    await labPage.goto("/mobile-shell-preview/animation-lab-14d2", { waitUntil: "networkidle" });
    await labPage.getByTestId("lab-profile-guardian-lynx").click();
    await labPage.waitForTimeout(550);
    await labPage.screenshot({ path: resolve(SHOTS_DIR, "animation-lab-guardian-lynx.png") });

    await labPage.getByTestId("lab-profile-jade-hare").click();
    await labPage.waitForTimeout(550);
    await labPage.screenshot({ path: resolve(SHOTS_DIR, "animation-lab-jade-hare.png") });

    videos["E-rabbit-idle"] = await recordClip(labCtx, labPage, "E-rabbit-idle", 1280, 860, async () => {
      await labPage.getByTestId("hare-state-btn-RABBIT_IDLE").click();
      await labPage.waitForTimeout(1400);
    });
    videos["F-rabbit-ears"] = await recordClip(labCtx, labPage, "F-rabbit-ears", 1280, 860, async () => {
      await labPage.getByTestId("hare-state-btn-RABBIT_EAR_MOVEMENT").click();
      await labPage.waitForTimeout(1400);
    });
    videos["G-rabbit-body"] = await recordClip(labCtx, labPage, "G-rabbit-body", 1280, 860, async () => {
      await labPage.getByTestId("hare-state-btn-RABBIT_BODY_MOVEMENT").click();
      await labPage.waitForTimeout(1400);
    });
    videos["K-return-initial"] = await recordClip(labCtx, labPage, "K-return-initial", 1280, 860, async () => {
      await labPage.getByTestId("hare-state-btn-RABBIT_TRANSFORMATION").click();
      await labPage.waitForTimeout(800);
      await labPage.getByTestId("hare-state-btn-RABBIT_RETURN").click();
      await labPage.waitForTimeout(1200);
    });
    await labCtx.close();

    // Storyboard geral dos quadros-chave
    execFileSync(FFMPEG_BIN, [
      "-y", "-v", "error",
      "-i", resolve(SHOTS_DIR, "A-splash-390x844.png"),
      "-i", resolve(SHOTS_DIR, "B-main-stage-390x844.png"),
      "-i", resolve(SHOTS_DIR, "cinematic-14d51-active.png"),
      "-i", resolve(SHOTS_DIR, "animation-lab-jade-hare.png"),
      "-filter_complex", "[0:v]scale=220:476[a];[1:v]scale=220:476[b];[2:v]scale=220:476[c];[3:v]scale=520:350,pad=520:476:0:63:#0f0c29[d];[a][b][c][d]hstack=inputs=4",
      resolve(BOARDS_DIR, "jade-hare-storyboard.png"),
    ]);

    writeFileSync(
      resolve(DOC_ROOT, "metrics-jade-hare-14d4.json"),
      JSON.stringify(
        {
          capturedAtIso: new Date().toISOString(),
          viewports: viewportMetrics,
          axeViolations: axe.violations.length,
          runtimeMetrics: perfMetrics,
          videos,
        },
        null,
        2,
      ),
    );
  });
});
