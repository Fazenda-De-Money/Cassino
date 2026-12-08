#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("/home/curto-circuito/Documentos/DEV/Cassino/apps/player/node_modules/@playwright/test");
const AxeBuilder = require("/home/curto-circuito/Documentos/DEV/Cassino/apps/player/node_modules/@axe-core/playwright").default;

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const GALLERY_DIR = path.resolve(TEST_DIR, "..");
const REPO_ROOT = path.resolve(GALLERY_DIR, "..");
const AFTER_DIR = path.join(REPO_ROOT, ".runtime-nextgen", "mission-20a1-evidence", "after");
const SHOTS_DIR = path.join(AFTER_DIR, "screenshots");
const VIDEOS_DIR = path.join(AFTER_DIR, "videos");
const PORT = 4120;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const VIEWPORTS = [
  { name: "320", width: 320, height: 568, featCols: 2, catCols: 2 },
  { name: "360", width: 360, height: 800, featCols: 2, catCols: 2 },
  { name: "390", width: 390, height: 844, featCols: 3, catCols: 2 },
  { name: "400", width: 400, height: 866, featCols: 3, catCols: 2 },
  { name: "430", width: 430, height: 932, featCols: 3, catCols: 2 },
  { name: "768", width: 768, height: 1024, featCols: 4, catCols: 4 },
  { name: "1024", width: 1024, height: 768, featCols: 5, catCols: 5 },
  { name: "1440", width: 1440, height: 900, featCols: 6, catCols: 6 },
  { name: "1920", width: 1920, height: 1080, featCols: 6, catCols: 6 },
];

async function waitHealth(url) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("Servidor 20A.1 não respondeu.");
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });
  for (const f of fs.readdirSync(VIDEOS_DIR)) fs.rmSync(path.join(VIDEOS_DIR, f), { force: true });

  const srv = spawn("node", [path.join(GALLERY_DIR, "server.mjs")], {
    env: { ...process.env, EDITORIAL_PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true });
  let allow503 = false;
  const consoleErrors = [];
  const httpErrors = [];
  const vpResults = [];

  try {
    await waitHealth(BASE_URL);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      recordVideo: { dir: VIDEOS_DIR, size: { width: 1280, height: 720 } },
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__perf = { lcp: 0, cls: 0, tbt: 0 };
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) window.__perf.lcp = Math.max(window.__perf.lcp, e.startTime);
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.__perf.cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) window.__perf.tbt += Math.max(0, e.duration - 50);
      }).observe({ type: "longtask", buffered: true });
    });

    page.on("console", (msg) => {
      if (msg.type() === "error" && !allow503) consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400 && !allow503) httpErrors.push(`${res.status()} ${res.url()}`);
    });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(BASE_URL, { waitUntil: "networkidle" });
      await page.waitForSelector(".game-card img");
      await page.evaluate(async () => {
        for (let y = 0; y <= document.body.scrollHeight; y += 350) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 35));
        }
        window.scrollTo(0, 0);
        await Promise.all([...document.querySelectorAll("img")].map((img) => (
          img.complete ? Promise.resolve() : new Promise((res) => {
            img.addEventListener("load", res, { once: true });
            img.addEventListener("error", res, { once: true });
          })
        )));
      });

      const m = await page.evaluate(() => {
        const doc = document.documentElement;
        const header = document.querySelector(".site-header")?.getBoundingClientRect();
        const hero = document.querySelector(".hero-card")?.getBoundingClientRect();
        const nav = document.querySelector(".bottom-nav")?.getBoundingClientRect();
        const firstCard = document.querySelector(".grid-featured .game-card")?.getBoundingClientRect();
        const favVis = document.querySelector(".fav-visual")?.getBoundingClientRect();
        const favBtn = document.querySelector(".fav-btn")?.getBoundingClientRect();
        const imgs = [...document.querySelectorAll("img")];
        const broken = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src);
        const bottomSvgs = [...document.querySelectorAll(".bottom-nav svg")].map((s) => Math.round(s.getBoundingClientRect().width));
        const bottomLabelSizes = [...document.querySelectorAll(".bottom-nav .bottom-item span")].map((s) => parseFloat(getComputedStyle(s).fontSize));
        const small = [...document.querySelectorAll(".site-header a, .site-header button, .hero-actions .btn, .cat-bar .chip, .fav-btn")]
          .filter((el) => el.offsetParent !== null && !el.classList.contains("search-clear"))
          .filter((el) => el.getBoundingClientRect().height < 43.5)
          .map((el) => el.className);
        return {
          overflowX: doc.scrollWidth - window.innerWidth,
          headerH: header ? Math.round(header.height) : 0,
          heroH: hero ? Math.round(hero.height) : 0,
          bottomNavH: nav ? Math.round(nav.height) : 0,
          firstCoverY: firstCard ? Math.round(firstCard.top) : 9999,
          firstCoverBottom: firstCard ? Math.round(firstCard.bottom) : 9999,
          favBtnW: favBtn ? Math.round(favBtn.width) : 0,
          favVisW: favVis ? Math.round(favVis.width) : 0,
          featCols: getComputedStyle(document.querySelector(".grid-featured")).gridTemplateColumns.trim().split(/\s+/).length,
          catCols: getComputedStyle(document.querySelector(".grid-catalog")).gridTemplateColumns.trim().split(/\s+/).length,
          brokenCount: broken.length,
          smallTargets: small,
          bottomSvgs,
          bottomLabelSizes,
          perf: window.__perf,
        };
      });

      assert.equal(m.overflowX <= 0, true, `Overflow X em ${vp.name}: ${m.overflowX}`);
      assert.equal(m.brokenCount, 0, `Imagens quebradas em ${vp.name}`);
      assert.equal(m.featCols, vp.featCols, `Colunas destaques em ${vp.name}`);
      assert.equal(m.catCols, vp.catCols, `Colunas catalogo em ${vp.name}`);
      assert.equal(m.smallTargets.length, 0, `Alvos <44px em ${vp.name}: ${m.smallTargets.join(",")}`);
      assert.ok(m.favBtnW >= 44, `Fav touch < 44px em ${vp.name}`);

      if (vp.width < 768) {
        assert.equal(m.bottomNavH, 64, `BottomNav ${vp.name}=${m.bottomNavH}`);
        assert.ok(m.favVisW >= 28 && m.favVisW <= 32, `Fav visual mobile ${vp.name}=${m.favVisW}`);
        assert.ok(m.bottomSvgs.every((w) => w >= 22 && w <= 24), `SVG nav mobile=${m.bottomSvgs}`);
        assert.ok(m.bottomLabelSizes.every((s) => s === 12), `Label nav mobile=${m.bottomLabelSizes}`);
      } else {
        assert.ok(m.favVisW >= 32 && m.favVisW <= 36, `Fav visual desktop ${vp.name}=${m.favVisW}`);
      }
      if (vp.width === 390) assert.ok(m.firstCoverY <= 490, `390 firstCoverY=${m.firstCoverY}`);
      if (vp.width === 1440) assert.ok(m.firstCoverBottom <= 900, `1440 1a linha visivel bottom=${m.firstCoverBottom}`);

      vpResults.push({ viewport: vp.name, ...m });
      await page.screenshot({ path: path.join(SHOTS_DIR, `${vp.name}.png`), fullPage: vp.name === "1440" || vp.name === "390" });
      if (vp.name === "400") await page.screenshot({ path: path.join(SHOTS_DIR, "400-mobile.png") });
    }

    // Desktop checks at 1440x900: Skip link offscreen at rest -> visible on Tab -> Enter focuses #main-content
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    const skipRestRight = await page.evaluate(() => Math.round(document.querySelector(".skip-link").getBoundingClientRect().right));
    assert.ok(skipRestRight <= 0, `Skip link deve ficar oculto em repouso, right=${skipRestRight}`);
    await page.keyboard.press("Tab");
    const skipFocusBox = await page.evaluate(() => {
      const el = document.querySelector(".skip-link");
      const r = el.getBoundingClientRect();
      return { isFocus: document.activeElement === el, w: r.width, h: r.height, left: r.left };
    });
    assert.equal(skipFocusBox.isFocus && skipFocusBox.left >= 0 && skipFocusBox.h >= 44, true, "Skip link visível ao focar");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "main-content");

    // Shared search, aliases ("lebre", "LEBRE", "lince"), empty state, rollback
    await page.fill("#header-search-input", "lince");
    await page.waitForTimeout(240);
    assert.equal(await page.inputValue("#catalog-search-input"), "lince");
    assert.equal(await page.locator(".grid-catalog .game-card").count(), 1);
    await page.fill("#catalog-search-input", "LEBRE");
    await page.waitForTimeout(240);
    assert.equal(await page.locator(".grid-catalog .game-card").count(), 1);
    await page.fill("#catalog-search-input", "dragao");
    await page.waitForTimeout(240);
    assert.equal(await page.locator(".empty-box").isVisible(), true);
    await page.click('.empty-box [data-action="clear-filters"]');
    await page.waitForTimeout(100);
    assert.equal(await page.locator(".grid-catalog .game-card").count(), 15);

    const favBtn = page.locator('.grid-catalog .game-card[data-slug="dados"] .fav-btn');
    await favBtn.click();
    await page.waitForTimeout(120);
    assert.equal(await favBtn.locator(".fav-visual").getAttribute("data-filled"), "true");
    allow503 = true;
    await page.route("**/api/favorites", (r) => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Erro 503" }) }));
    await favBtn.click();
    await page.waitForTimeout(120);
    assert.equal(await favBtn.locator(".fav-visual").getAttribute("data-filled"), "true");
    await page.unroute("**/api/favorites");
    allow503 = false;

    // Axe-core WCAG 2A/2AA on 1440 home, 1440 account, and 390 home + zoom 200%
    const axeHomeDesktop = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    assert.equal(axeHomeDesktop.violations.length, 0, `Axe desktop home: ${JSON.stringify(axeHomeDesktop.violations.map((v) => v.id))}`);

    await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
    await page.waitForTimeout(120);
    const zoomBroken = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2);
    assert.equal(zoomBroken, true, "Zoom 200% sem overflow crítico no container 1440");
    await page.evaluate(() => { document.documentElement.style.zoom = "1"; });

    await page.click('.desktop-nav a[href="/account"]');
    await page.waitForSelector("#account-heading");
    const axeAccount = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    assert.equal(axeAccount.violations.length, 0, `Axe account: ${JSON.stringify(axeAccount.violations.map((v) => v.id))}`);

    // Mobile 390x844 drawer trap + Axe + demo
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    const axeHomeMobile = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    assert.equal(axeHomeMobile.violations.length, 0, `Axe mobile home: ${JSON.stringify(axeHomeMobile.violations.map((v) => v.id))}`);

    await page.click('[data-action="open-drawer"]');
    await page.waitForSelector("#drawer-panel");
    await page.waitForTimeout(280);
    await page.screenshot({ path: path.join(SHOTS_DIR, "390-drawer.png") });
    await page.keyboard.press("Shift+Tab");
    assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest("#drawer-panel"))), true, "Focus trap mantém foco no drawer");
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("data-action")), "open-drawer");

    const vid = page.video();
    await context.close();
    const rawVid = await vid.path();
    if (rawVid && fs.existsSync(rawVid)) fs.renameSync(rawVid, path.join(VIDEOS_DIR, "navigation-editorial-20a1.webm"));

    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(" | ")}`);
    assert.equal(httpErrors.length, 0, `HTTP errors: ${httpErrors.join(" | ")}`);

    fs.writeFileSync(path.join(AFTER_DIR, "metrics-after.json"), JSON.stringify({
      viewports: vpResults,
      axeViolations: { desktopHome: axeHomeDesktop.violations.length, account: axeAccount.violations.length, mobileHome: axeHomeMobile.violations.length },
      zoom200Ok: zoomBroken,
      consoleErrors,
      httpErrors,
    }, null, 2));
    console.log("PLAYWRIGHT_QA_20A1_PASS", JSON.stringify(vpResults.map((v) => ({ vp: v.viewport, ov: v.overflowX, firstY: v.firstCoverY, fav: `${v.favVisW}/${v.favBtnW}`, navH: v.bottomNavH, lcp: Math.round(v.perf.lcp) }))));
  } finally {
    await browser.close();
    srv.kill("SIGTERM");
  }
}

run().catch((err) => {
  console.error("PLAYWRIGHT_QA_20A1_FAIL:", err);
  process.exit(1);
});
