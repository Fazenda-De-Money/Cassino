import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const TARGET_VIEWPORTS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

const SCREENSHOT_DIR = path.resolve(process.cwd(), "../../docs/player/screenshots/04a2");

test.describe("Esmeralda Clássica 04A.2 — Home & Shell Desktop (:3302)", () => {
  for (const vp of TARGET_VIEWPORTS) {
    test(`renderiza fielmente a Proposta A em ${vp.width}x${vp.height}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(String(e)));
      page.on("console", (msg) => {
        if (msg.type() === "error" && !msg.text().includes("401 (Unauthorized)")) {
          consoleErrors.push(msg.text());
        }
      });

      await page.goto("/", { waitUntil: "networkidle" });

      const metrics = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll("img"));
        const brokenImgs = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src);
        const navLinks = Array.from(document.querySelectorAll('[data-shell-nav="desktop-horizontal"] a'));
        const navTops = navLinks.map((el) => el.getBoundingClientRect().top);
        const headerMain = document.querySelector('[data-shell-header-main="desktop"]');
        const navBar = document.querySelector('[data-shell-nav="desktop-horizontal"]');
        const firstCard = document.querySelector("[data-model-card]");
        const interactives = [
          ...Array.from(document.querySelectorAll('[data-shell-header="desktop"] a, [data-shell-header="desktop"] button')),
          ...navLinks,
          ...Array.from(document.querySelectorAll('[data-shell-banner="emerald-hero"] a')),
          ...Array.from(document.querySelectorAll('main input, main select, main button[type="button"]')),
        ];
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          asideCount: document.querySelectorAll("aside").length,
          headerH: headerMain?.getBoundingClientRect().height ?? 0,
          navH: navBar?.getBoundingClientRect().height ?? 0,
          navSpread: Math.max(...navTops) - Math.min(...navTops),
          imgCount: imgs.length,
          brokenImgs,
          cardCount: document.querySelectorAll("[data-model-card]").length,
          firstCardTop: firstCard?.getBoundingClientRect().top ?? 9999,
          minTargetH: Math.min(...interactives.map((el) => el.getBoundingClientRect().height)),
          hasTechJargon: /\b(03C|04A|Loopback|Placeholders|CLS)\b/i.test(document.body.innerText),
        };
      });

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
      expect(metrics.asideCount).toBe(0);
      expect(Math.abs(metrics.headerH - 64)).toBeLessThanOrEqual(1);
      expect(Math.abs(metrics.navH - 48)).toBeLessThanOrEqual(1);
      expect(metrics.navSpread).toBeLessThanOrEqual(4);
      expect(metrics.imgCount).toBeGreaterThanOrEqual(5);
      expect(metrics.brokenImgs).toEqual([]);
      expect(metrics.cardCount).toBe(4);
      expect(metrics.firstCardTop).toBeLessThan(vp.height);
      expect(metrics.minTargetH).toBeGreaterThanOrEqual(44);
      expect(metrics.hasTechJargon).toBe(false);

      if (process.env.CAPTURE_04A2_SCREENSHOTS === "1") {
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, `emerald-${vp.width}x${vp.height}.png`) });
        if (vp.width === 1920) {
          await page.screenshot({
            path: path.join(SCREENSHOT_DIR, "emerald-1920x1080-fullpage.png"),
            fullPage: true,
          });
        }
      }

      await ctx.close();
    });
  }

  test("busca, filtros, teclado, dark/light axe-core e reduced-motion", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    await page.goto("/", { waitUntil: "networkidle" });

    // Busca + filtro
    const search = page.getByLabel("Buscar simulação");
    await search.fill("Dado");
    await expect(page.locator("[data-model-card]")).toHaveCount(1);
    await search.fill("");
    await expect(page.locator("[data-model-card]")).toHaveCount(4);

    // Navegação horizontal por teclado
    const explore = page.locator('[data-shell-nav="desktop-horizontal"] a', { hasText: "Explorar" });
    await explore.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('[data-shell-nav="desktop-horizontal"] a', { hasText: "Simulações" })).toBeFocused();

    // Axe-core dark & light
    const axeDark = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeDark.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    await page.getByRole("button", { name: "Ativar tema claro" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.waitForTimeout(300);
    const axeLight = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axeLight.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);
    await ctx.close();

    // Reduced motion
    const rmCtx = await browser.newContext({ viewport: { width: 1024, height: 768 }, reducedMotion: "reduce" });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto("/", { waitUntil: "networkidle" });
    const maxTransitionSec = await rmPage.evaluate(() => {
      const els = Array.from(document.querySelectorAll("a, button"));
      return Math.max(...els.map((el) => parseFloat(getComputedStyle(el).transitionDuration) || 0));
    });
    expect(maxTransitionSec).toBeLessThanOrEqual(0.001);
    await rmCtx.close();
  });
});
