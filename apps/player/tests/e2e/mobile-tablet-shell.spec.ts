import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const SCREENSHOTS_DIR = resolve(
  process.cwd(),
  "../../docs/mobile-shell/screenshots-04b2",
);

const BOUNDARY_MATRIX = [
  { w: 320, h: 568, tier: "mobile", expHeaderH: 56, expectMobileUI: true },
  { w: 360, h: 800, tier: "mobile", expHeaderH: 56, expectMobileUI: true },
  { w: 390, h: 844, tier: "mobile", expHeaderH: 56, expectMobileUI: true },
  { w: 430, h: 932, tier: "mobile", expHeaderH: 56, expectMobileUI: true },
  { w: 767, h: 800, tier: "mobile", expHeaderH: 56, expectMobileUI: true },
  { w: 768, h: 1024, tier: "tablet", expHeaderH: 60, expectMobileUI: true },
  { w: 769, h: 800, tier: "tablet", expHeaderH: 60, expectMobileUI: true },
  { w: 1023, h: 800, tier: "tablet", expHeaderH: 60, expectMobileUI: true },
  { w: 1024, h: 768, tier: "desktop-compact", expHeaderH: 112, expectMobileUI: false },
  { w: 1025, h: 800, tier: "desktop-compact", expHeaderH: 112, expectMobileUI: false },
  { w: 1179, h: 800, tier: "desktop-compact", expHeaderH: 112, expectMobileUI: false },
  { w: 1180, h: 800, tier: "desktop-full", expHeaderH: 112, expectMobileUI: false },
  { w: 844, h: 390, tier: "short-landscape", expHeaderH: 44, expectMobileUI: true },
] as const;

const FORBIDDEN_INFRA = ["localhost", "127.0.0.1", "worktree", "gateway", "ledger", "sha-256", "slot 01"];

test.describe("CORE_ZERO Emerald Mobile & Tablet (Mission 04B.2 — :3304)", () => {
  test.beforeAll(() => {
    mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  });

  test("valida 13 viewports, imagens carregadas, alvos >=44px, zero colisões, zoom e 0 infra", async ({
    page,
  }) => {
    await page.goto("/mobile-shell-preview", { waitUntil: "networkidle" });

    for (const vp of BOUNDARY_MATRIX) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.waitForTimeout(80);

      const metrics = await page.evaluate((terms) => {
        const vis = (el: Element | null) => {
          if (!el) return false;
          const s = getComputedStyle(el);
          if (s.display === "none" || s.visibility === "hidden") return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };

        const vw = window.innerWidth;
        const scrollW = document.documentElement.scrollWidth;
        const metaViewport =
          document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "";
        const zoomAllowed = !/maximum-scale=1|user-scalable=no/i.test(metaViewport);
        const mobileHeader = document.querySelector('header[aria-label="Cabeçalho mobile"]');
        const desktopHeader = document.querySelector('[data-testid="desktop-t3-handoff-header"]');
        const ham = document.querySelector('button[aria-controls="mobile-shell-drawer"]');
        const input = document.getElementById("preview-search");
        const inputFontPx = input ? parseFloat(getComputedStyle(input).fontSize) : 0;

        const brokenImgs = Array.from(document.querySelectorAll("img"))
          .filter((img) => vis(img) && (!img.complete || img.naturalWidth === 0))
          .map((img) => img.getAttribute("src"));

        const controls = Array.from(
          document.querySelectorAll("#mobile-preview-shell button, #mobile-preview-shell a, #mobile-preview-shell input, #mobile-preview-shell select"),
        ).filter((el) => vis(el));

        const lt44 = controls
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { tag: el.tagName, text: (el.textContent || "").trim(), w: r.width, h: r.height };
          })
          .filter((r) => r.w < 43.5 || r.h < 43.5);

        const rects = controls.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            txt: (el.textContent || el.getAttribute("aria-label") || el.id).trim(),
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
          };
        });

        const overlaps: Array<[string, string]> = [];
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i]!;
            const b = rects[j]!;
            if (a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5) {
              overlaps.push([a.txt, b.txt]);
            }
          }
        }

        const bodyLower = (document.body.innerText || "").toLowerCase();
        const foundForbidden = terms.filter((t) => bodyLower.includes(t));

        return {
          overflowPx: Math.max(0, scrollW - vw),
          zoomAllowed,
          hasViewportCover: metaViewport.includes("viewport-fit=cover"),
          mobileHeaderVis: vis(mobileHeader),
          desktopHeaderVis: vis(desktopHeader),
          mobileHeaderH: mobileHeader ? Math.round(mobileHeader.getBoundingClientRect().height) : 0,
          desktopHeaderH: desktopHeader ? Math.round(desktopHeader.getBoundingClientRect().height) : 0,
          hamVis: vis(ham),
          leftRailCount: document.querySelectorAll('[data-testid="left-rail"], .left-rail').length,
          inputFontPx,
          brokenImgs,
          lt44,
          overlaps,
          foundForbidden,
        };
      }, FORBIDDEN_INFRA);

      expect(metrics.overflowPx, `Overflow at ${vp.w}x${vp.h}`).toBe(0);
      expect(metrics.zoomAllowed, `Zoom at ${vp.w}x${vp.h}`).toBe(true);
      expect(metrics.hasViewportCover).toBe(true);
      expect(metrics.inputFontPx).toBeGreaterThanOrEqual(16);
      expect(metrics.brokenImgs, `Broken images at ${vp.w}x${vp.h}`).toEqual([]);
      expect(metrics.lt44, `Small targets at ${vp.w}x${vp.h}`).toEqual([]);
      expect(metrics.overlaps, `Overlaps at ${vp.w}x${vp.h}`).toEqual([]);
      expect(metrics.foundForbidden).toEqual([]);
      expect(metrics.leftRailCount).toBe(0);

      if (vp.expectMobileUI) {
        expect(metrics.mobileHeaderVis).toBe(true);
        expect(metrics.hamVis).toBe(true);
        expect(metrics.desktopHeaderVis).toBe(false);
        expect(metrics.mobileHeaderH, `MobileHeader height at ${vp.w}x${vp.h}`).toBe(vp.expHeaderH);
      } else {
        expect(metrics.mobileHeaderVis).toBe(false);
        expect(metrics.hamVis).toBe(false);
        expect(metrics.desktopHeaderVis).toBe(true);
        expect(metrics.desktopHeaderH).toBe(vp.expHeaderH);
      }

      if (vp.w === 320) await page.screenshot({ path: resolve(SCREENSHOTS_DIR, "emerald-320x568.png") });
      if (vp.w === 360) await page.screenshot({ path: resolve(SCREENSHOTS_DIR, "emerald-360x800.png") });
      if (vp.w === 390) await page.screenshot({ path: resolve(SCREENSHOTS_DIR, "emerald-390x844.png") });
      if (vp.w === 430) await page.screenshot({ path: resolve(SCREENSHOTS_DIR, "emerald-430x932.png") });
      if (vp.w === 768) await page.screenshot({ path: resolve(SCREENSHOTS_DIR, "emerald-768x1024.png") });
      if (vp.w === 844 && vp.h === 390) {
        await page.screenshot({ path: resolve(SCREENSHOTS_DIR, "emerald-844x390-landscape.png") });
      }
      if (vp.w === 1024) await page.screenshot({ path: resolve(SCREENSHOTS_DIR, "emerald-1024x768-t3-handoff.png") });
    }
  });

  test("valida MobileDrawer, MobileFilterSheet, filtragem real e resize >= 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/mobile-shell-preview", { waitUntil: "networkidle" });

    const ham = page.locator('button[aria-controls="mobile-shell-drawer"]');
    await ham.click();
    const drawer = page.locator("#mobile-shell-drawer");
    await expect(drawer).toBeVisible();
    await page.screenshot({ path: resolve(SCREENSHOTS_DIR, "emerald-390x844-drawer.png") });

    const lockState = await page.evaluate(() => ({
      inert: (document.getElementById("mobile-preview-shell") as HTMLElement)?.inert,
      locked: document.body.classList.contains("cz-drawer-locked"),
      focusedLabel: document.activeElement?.getAttribute("aria-label"),
    }));
    expect(lockState.inert).toBe(true);
    expect(lockState.locked).toBe(true);
    expect(lockState.focusedLabel).toBe("Fechar menu de navegação");

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();

    // Auto-close ao cruzar 1024px
    await page.setViewportSize({ width: 768, height: 1024 });
    await ham.click();
    await expect(drawer).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(drawer).toBeHidden();

    // FilterSheet + filtro de categoria em mobile
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: /^Filtros$/i }).click();
    const sheet = page.locator("#emerald-mobile-filter-sheet");
    await expect(sheet).toBeVisible();
    await page.screenshot({ path: resolve(SCREENSHOTS_DIR, "emerald-390x844-filter-sheet.png") });

    await sheet.locator("button", { hasText: /Dados/i }).click();
    await sheet.getByRole("button", { name: "Aplicar" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.locator('[data-model-card="dice"]')).toBeVisible();
    await expect(page.locator('[data-model-card="roulette_eu"]')).toBeHidden();
  });

  test("respeita prefers-reduced-motion e passa axe-core WCAG 2A/2AA em dark e light", async ({ browser }) => {
    const rmCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto("http://127.0.0.1:3304/mobile-shell-preview", { waitUntil: "networkidle" });
    const maxTr = await rmPage.evaluate(() => {
      const els = Array.from(document.querySelectorAll(".cz-mobile-surface, .cz-mobile-surface *"));
      return Math.max(...els.map((el) => parseFloat(getComputedStyle(el).transitionDuration) || 0));
    });
    expect(maxTr).toBeLessThanOrEqual(0.001);
    await rmCtx.close();

    const a11yCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await a11yCtx.newPage();
    await page.goto("http://127.0.0.1:3304/mobile-shell-preview", { waitUntil: "networkidle" });

    for (const theme of ["dark", "light"] as const) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
      }, theme);
      await page.waitForTimeout(220);
      for (const [w, h] of [[320, 568], [360, 800], [390, 844], [768, 1024], [1024, 768]] as const) {
        await page.setViewportSize({ width: w, height: h });
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(results.violations, `Axe ${theme} ${w}x${h}`).toEqual([]);
      }
    }
    await a11yCtx.close();
  });
});
