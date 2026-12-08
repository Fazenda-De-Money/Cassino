#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("/home/curto-circuito/Documentos/DEV/Cassino/apps/player/node_modules/@playwright/test");

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const GALLERY_DIR = path.resolve(TEST_DIR, "..");
const REPO_ROOT = path.resolve(GALLERY_DIR, "..");
const EVIDENCE_DIR = path.join(REPO_ROOT, ".runtime-nextgen", "mission-20a-evidence");
const SHOTS_DIR = path.join(EVIDENCE_DIR, "screenshots");
const VIDEOS_DIR = path.join(EVIDENCE_DIR, "videos");
const PORT = 4120;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const VIEWPORTS = [
  { name: "320", width: 320, height: 640, featCols: 2, catCols: 2 },
  { name: "360", width: 360, height: 800, featCols: 2, catCols: 2 },
  { name: "390-home", width: 390, height: 844, featCols: 3, catCols: 2 },
  { name: "430", width: 430, height: 932, featCols: 3, catCols: 2 },
  { name: "768", width: 768, height: 1024, featCols: 4, catCols: 3 },
  { name: "1024", width: 1024, height: 768, featCols: 5, catCols: 4 },
  { name: "1440-home", width: 1440, height: 900, featCols: 6, catCols: 6 },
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
  throw new Error("Servidor 20A não respondeu ao healthcheck.");
}

function colsCount(el) {
  const cols = getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/);
  return cols.length;
}

async function run() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });

  const srv = spawn("node", [path.join(GALLERY_DIR, "server.mjs")], {
    env: { ...process.env, EDITORIAL_PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true });
  let allow503 = false;
  const consoleErrors = [];
  const httpErrors = [];
  const viewportMetrics = [];

  try {
    await waitHealth(BASE_URL);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      recordVideo: { dir: VIDEOS_DIR, size: { width: 1280, height: 720 } },
    });
    const page = await context.newPage();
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
          await new Promise((r) => setTimeout(r, 40));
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
        const docEl = document.documentElement;
        const header = document.querySelector(".site-header")?.getBoundingClientRect();
        const hero = document.querySelector(".hero-card")?.getBoundingClientRect();
        const nav = document.querySelector(".bottom-nav")?.getBoundingClientRect();
        const firstCard = document.querySelector(".grid-featured .game-card")?.getBoundingClientRect();
        const featGrid = document.querySelector(".grid-featured");
        const catGrid = document.querySelector(".grid-catalog");
        const imgs = [...document.querySelectorAll("img")].filter((i) => i.offsetParent !== null || i.classList.contains("hero-img"));
        const brokenImgs = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src);
        const h1Style = getComputedStyle(document.querySelector("h1"));
        const targets = [...document.querySelectorAll(".site-header a, .site-header button, .hero-actions .btn, .cat-bar .chip, .fav-btn")]
          .filter((el) => el.offsetParent !== null)
          .map((el) => ({ cls: el.className, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }));
        const smallTargets = targets.filter((t) => t.h < 43.5);
        return {
          overflowX: docEl.scrollWidth - window.innerWidth,
          scrollWidth: docEl.scrollWidth,
          innerWidth: window.innerWidth,
          headerH: header ? Math.round(header.height) : 0,
          heroH: hero ? Math.round(hero.height) : 0,
          bottomNavH: nav ? Math.round(nav.height) : 0,
          firstCoverY: firstCard ? Math.round(firstCard.top) : 9999,
          featCols: featGrid ? getComputedStyle(featGrid).gridTemplateColumns.trim().split(/\s+/).length : 0,
          catCols: catGrid ? getComputedStyle(catGrid).gridTemplateColumns.trim().split(/\s+/).length : 0,
          brokenImgs,
          h1FontStyle: h1Style.fontStyle,
          smallTargets,
          featuredCount: document.querySelectorAll(".grid-featured .game-card").length,
          catalogCount: document.querySelectorAll(".grid-catalog .game-card").length,
        };
      });

      assert.equal(m.overflowX <= 0, true, `Overflow X em ${vp.name}: ${m.overflowX}`);
      assert.equal(m.brokenImgs.length, 0, `Imagens quebradas em ${vp.name}: ${m.brokenImgs.join(",")}`);
      assert.equal(m.featCols, vp.featCols, `Colunas destaques em ${vp.name}`);
      assert.equal(m.catCols, vp.catCols, `Colunas catalogo em ${vp.name}`);
      assert.equal(m.featuredCount, 6, "Destaques deve ter 6 jogos");
      assert.equal(m.catalogCount, 15, "Catalogo deve ter 15 jogos reais");
      assert.notEqual(m.h1FontStyle, "italic", "H1 não pode usar itálico");
      assert.equal(m.smallTargets.length, 0, `Alvos < 44px em ${vp.name}: ${JSON.stringify(m.smallTargets)}`);

      if (vp.width === 390) {
        assert.ok(m.headerH >= 56 && m.headerH <= 64, `Header 390px=${m.headerH}`);
        assert.ok(m.heroH >= 196 && m.heroH <= 220, `Hero 390px=${m.heroH}`);
        assert.ok(m.bottomNavH >= 60 && m.bottomNavH <= 64, `BottomNav 390px=${m.bottomNavH}`);
        assert.ok(m.firstCoverY <= 490, `1a capa deve iniciar <= 490px, atual=${m.firstCoverY}`);
      }
      if (vp.width === 1440) {
        assert.ok(m.headerH >= 64 && m.headerH <= 72, `Header 1440px=${m.headerH}`);
        assert.ok(m.heroH >= 320 && m.heroH <= 360, `Hero 1440px=${m.heroH}`);
      }
      viewportMetrics.push({ viewport: vp.name, ...m });
      await page.screenshot({ path: path.join(SHOTS_DIR, `${vp.name}.png`), fullPage: vp.name.includes("home") });
    }

    // Desktop functional journeys at 1440x900
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    const homeText = await page.textContent("#main-content");
    assert.equal(homeText.includes("Dragão de Jade"), false, "Dragão de Jade nunca pode aparecer na Home");

    // Search with accent normalization & empty state
    await page.fill("#catalog-search-input", "lebre");
    await page.waitForTimeout(260);
    assert.equal(await page.locator(".grid-catalog .game-card").count(), 1);
    await page.fill("#catalog-search-input", "dragao");
    await page.waitForTimeout(260);
    assert.equal(await page.locator(".empty-box").isVisible(), true);
    await page.click('.empty-box [data-action="clear-filters"]');
    await page.waitForTimeout(100);
    assert.equal(await page.locator(".grid-catalog .game-card").count(), 15);

    // Category filters (none empty) & Sort
    for (const cat of ["destaques", "slots", "mesa", "outros", "todos"]) {
      await page.click(`.chip[data-category="${cat}"]`);
      const count = await page.locator(".grid-catalog .game-card").count();
      assert.ok(count > 0, `Categoria ${cat} vazia`);
    }
    await page.selectOption("#catalog-sort", "recent_desc");
    const firstRecent = await page.locator(".grid-catalog .game-card").first().getAttribute("data-slug");
    await page.selectOption("#catalog-sort", "title_asc");
    const firstAlpha = await page.locator(".grid-catalog .game-card").first().getAttribute("data-slug");
    assert.notEqual(firstRecent, firstAlpha, "Ordenação deve alterar primeiro item");

    // Independent favorite button + rollback test
    const favBtn = page.locator('.grid-catalog .game-card[data-slug="dados"] .fav-btn');
    const beforeFav = await favBtn.getAttribute("aria-pressed");
    await favBtn.click();
    await page.waitForTimeout(150);
    assert.notEqual(await favBtn.getAttribute("aria-pressed"), beforeFav);
    assert.equal(new URL(page.url()).pathname, "/");

    allow503 = true;
    await page.route("**/api/favorites", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Falha simulada" }) }));
    const preErrFav = await favBtn.getAttribute("aria-pressed");
    await favBtn.click();
    await page.waitForTimeout(150);
    assert.equal(await favBtn.getAttribute("aria-pressed"), preErrFav, "Rollback deve restaurar estado");
    await page.unroute("**/api/favorites");
    allow503 = false;

    await page.click('.desktop-nav a[href="/games"]');
    await page.waitForSelector("#catalog-heading");
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-games.png") });

    await page.click('.desktop-nav a[href="/account"]');
    await page.waitForSelector("#account-heading");
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-account.png") });

    // Visit all account sections + reduced motion + logout/login
    for (const sec of ["security", "history", "preferences", "privacy", "responsible-use", "support", "notifications"]) {
      await page.click(`.account-list a[href="/account/${sec}"]`);
      await page.waitForTimeout(60);
    }
    await page.click('.account-list a[href="/account/preferences"]');
    await page.check('input[data-action="pref-toggle"][data-field="reducedMotion"]');
    await page.waitForTimeout(100);
    assert.equal(await page.getAttribute("body", "data-reduced-motion"), "true");
    await page.uncheck('input[data-action="pref-toggle"][data-field="reducedMotion"]');
    await page.click('[data-action="logout"]');
    await page.waitForSelector('[data-action="login-synthetic"]');
    await page.click('[data-action="login-synthetic"]');
    await page.waitForSelector("#account-heading");

    await page.goto(`${BASE_URL}/art-audit`, { waitUntil: "networkidle" });
    await page.screenshot({ path: path.join(SHOTS_DIR, "1440-art-audit.png") });

    // Mobile drawer + stage bottom-nav hide + return in 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await page.click('[data-action="open-drawer"]');
    await page.waitForSelector("#drawer-panel");
    await page.screenshot({ path: path.join(SHOTS_DIR, "390-drawer.png") });
    await page.keyboard.press("Escape");
    const focusedAct = await page.evaluate(() => document.activeElement?.getAttribute("data-action"));
    assert.equal(focusedAct, "open-drawer", "Escape deve restaurar foco ao gatilho");

    await page.click('.grid-featured .game-card[data-slug="touro-obsidiana"] .card-link');
    await page.waitForSelector('[data-action="back-to-catalog"]');
    assert.equal(await page.getAttribute("body", "data-stage-mode"), "true");
    assert.equal(await page.locator(".bottom-nav").isVisible(), false);
    await page.screenshot({ path: path.join(SHOTS_DIR, "390-demo.png") });
    await page.click('[data-action="back-to-catalog"]');
    await page.waitForSelector(".hero-card");

    await page.click('.bottom-nav a[href="/account"]');
    await page.waitForSelector("#account-heading");
    await page.screenshot({ path: path.join(SHOTS_DIR, "390-account.png") });

    const videoObj = page.video();
    await context.close();
    const rawVideo = await videoObj.path();
    const finalVideo = path.join(VIDEOS_DIR, "navigation-editorial-20a.webm");
    if (rawVideo && fs.existsSync(rawVideo)) fs.renameSync(rawVideo, finalVideo);

    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(" | ")}`);
    assert.equal(httpErrors.length, 0, `HTTP errors: ${httpErrors.join(" | ")}`);

    fs.writeFileSync(path.join(EVIDENCE_DIR, "metrics.json"), JSON.stringify({ viewports: viewportMetrics, consoleErrors, httpErrors }, null, 2));
    console.log("PLAYWRIGHT_QA_20A_PASS", JSON.stringify(viewportMetrics.map((v) => ({ vp: v.viewport, overflow: v.overflowX, headerH: v.headerH, heroH: v.heroH, firstCoverY: v.firstCoverY, cols: `${v.featCols}/${v.catCols}` }))));
  } finally {
    await browser.close();
    srv.kill("SIGTERM");
  }
}

run().catch((err) => {
  console.error("PLAYWRIGHT_QA_20A_FAIL:", err);
  process.exit(1);
});
