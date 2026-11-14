#!/usr/bin/env node
import { chromium } from "@playwright/test";

const BASE_URL = process.env.PLAYER_METRICS_URL || "http://127.0.0.1:3002";

async function measureRoute(page, cdp, route) {
  const jsChunks = [];
  const onResponse = async (res) => {
    const url = res.url();
    if (url.includes("/_next/static/chunks/") && url.endsWith(".js")) {
      const body = await res.body().catch(() => null);
      const text = body ? body.toString("utf8") : "";
      const hasPixi = /AbstractRenderer|WebGLRenderer|TextureSource/.test(text);
      jsChunks.push({ url: url.split("/chunks/")[1] ?? url, bytes: body?.length ?? 0, hasPixi });
    }
  };
  page.on("response", onResponse);

  await page.addInitScript(() => {
    window.__webVitals = { lcpMs: null, cls: 0 };
    try {
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) window.__webVitals.lcpMs = Math.round(last.startTime);
      }).observe({ type: "largest-contentful-paint", buffered: true });

      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__webVitals.cls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch {
      // Ambientes sem suporte observer
    }
  });

  const t0 = performance.now();
  await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
  const navMs = Math.round(performance.now() - t0);
  await page.waitForTimeout(350);

  const vitals = await page.evaluate(() => ({
    lcpMs: window.__webVitals?.lcpMs ?? null,
    cls: Number((window.__webVitals?.cls ?? 0).toFixed(4)),
    domNodes: document.querySelectorAll("*").length,
  }));

  const metricsResp = await cdp.send("Performance.getMetrics");
  const heapUsed = metricsResp.metrics.find((m) => m.name === "JSHeapUsedSize")?.value ?? null;
  page.off("response", onResponse);

  const hasPixiChunk = jsChunks.some((c) => c.hasPixi);
  const totalChunkBytes = jsChunks.reduce((acc, c) => acc + c.bytes, 0);

  return {
    route,
    navMs,
    lcpMs: vitals.lcpMs,
    cls: vitals.cls,
    domNodes: vitals.domNodes,
    jsHeapBytes: heapUsed,
    chunkCount: jsChunks.length,
    chunkBytes: totalChunkBytes,
    hasPixiChunk,
  };
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "/usr/bin/google-chrome",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");

  const home = await measureRoute(page, cdp, "/");
  const catalog = await measureRoute(page, cdp, "/catalog");
  const simulation = await measureRoute(page, cdp, "/simulation");
  const roulette = await measureRoute(page, cdp, "/simulation/roulette_eu");

  // Amostra FPS via requestAnimationFrame (~30 frames) e latência de interação
  const fpsSample = await page.evaluate(async () => {
    const start = performance.now();
    await new Promise((resolve) => {
      let count = 0;
      const step = () => {
        count += 1;
        if (count >= 30) resolve();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    const elapsed = performance.now() - start;
    return Number(((30 / elapsed) * 1000).toFixed(1));
  });

  const verification = await measureRoute(page, cdp, "/verification");
  const clickStart = performance.now();
  await page.getByRole("tab", { name: /Elegibilidade/i }).click();
  const inpProxyMs = Number((performance.now() - clickStart).toFixed(2));

  // Volta para `/` para conferir estabilização do JSHeap após desmontar PixiJS
  const afterReturnHome = await measureRoute(page, cdp, "/");

  await browser.close();

  console.log(
    JSON.stringify(
      {
        measuredAt: new Date().toISOString(),
        baseUrl: BASE_URL,
        routes: [home, catalog, simulation, roulette, verification],
        rouletteFpsSample: fpsSample,
        verificationTabInteractionMs: inpProxyMs,
        heapUsedBytes: {
          initialHome: home.jsHeapBytes,
          onRouletteStage: roulette.jsHeapBytes,
          afterReturningHome: afterReturnHome.jsHeapBytes,
        },
        pixiLeakOnHome: home.hasPixiChunk,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
