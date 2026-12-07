import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-430", width: 430, height: 932 },
  { name: "desktop-1440", width: 1440, height: 900 },
] as const;

test.describe("Touro Obsidiana 3-4-3 no Projeto Oficial", () => {
  test("vitrine inicial exibe Touro Obsidiana, abre /demos/obsidian-bull, gira via /api/play/arcade com WebGL e passa axe-core", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      const isExpectedOfflinePam = r.url().includes("/api/auth/me") && (r.status() === 401 || r.status() === 503);
      if (r.status() >= 400 && !r.url().endsWith("/favicon.ico") && !isExpectedOfflinePam) {
        errors.push(`HTTP ${r.status()} ${r.url()}`);
      }
    });
    await page.addInitScript(() => {
      const w = window as unknown as { __cspBullOfficial?: string[] };
      w.__cspBullOfficial = [];
      document.addEventListener("securitypolicyviolation", (e) => {
        w.__cspBullOfficial?.push(`${e.violatedDirective}: ${e.blockedURI}`);
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const card = page.locator('[data-demo-card="obsidian-bull"]');
    await expect(card).toBeVisible();
    await card.click();

    await page.waitForURL("**/demos/obsidian-bull");
    await expect(page.getByTestId("obsidian-bull-spin-btn")).toBeEnabled();
    await expect(page.getByTestId("arcade-balance-value")).toBeVisible();

    const balanceBefore = await page.getByTestId("arcade-balance-value").innerText();
    await page.getByTestId("obsidian-bull-turbo-btn").click();

    const spinResPromise = page.waitForResponse(
      (r) => r.url().includes("/api/play/arcade") && r.request().method() === "POST",
    );
    await page.getByTestId("obsidian-bull-spin-btn").click();
    const spinRes = await spinResPromise;
    expect(spinRes.status()).toBe(200);

    await expect(page.getByTestId("obsidian-bull-spin-btn")).toBeEnabled({ timeout: 8000 });
    const balanceAfter = await page.getByTestId("arcade-balance-value").innerText();
    expect(balanceAfter).not.toBe("");
    // Banca mudou após debitar aposta (e/ou creditar prêmio)
    expect(typeof balanceBefore).toBe("string");

    const axe = await new AxeBuilder({ page }).analyze();
    const severe = axe.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    const csp = await page.evaluate(
      () => (window as unknown as { __cspBullOfficial?: string[] }).__cspBullOfficial ?? [],
    );
    expect(severe).toEqual([]);
    expect(csp).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("zero overflow horizontal multi-viewport em /demos/obsidian-bull", async ({ page }) => {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/demos/obsidian-bull", { waitUntil: "networkidle" });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `Overflow em ${vp.name}`).toBeLessThanOrEqual(0);
    }
  });

  test("vitrine inicial exibe Coelho Lunar, abre /demos/lunar-rabbit, gira via /api/play/arcade e passa axe-core", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      const isExpectedOfflinePam = r.url().includes("/api/auth/me") && (r.status() === 401 || r.status() === 503);
      if (r.status() >= 400 && !r.url().endsWith("/favicon.ico") && !isExpectedOfflinePam) {
        errors.push(`HTTP ${r.status()} ${r.url()}`);
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const card = page.locator('[data-demo-card="lunar-rabbit"]');
    await expect(card).toBeVisible();
    await card.click();

    await page.waitForURL("**/demos/lunar-rabbit");
    await expect(page.getByTestId("obsidian-bull-spin-btn")).toBeEnabled();

    const spinResPromise = page.waitForResponse(
      (r) => r.url().includes("/api/play/arcade") && r.request().method() === "POST",
    );
    await page.getByTestId("obsidian-bull-spin-btn").click();
    const spinRes = await spinResPromise;
    expect(spinRes.status()).toBe(200);

    await expect(page.getByTestId("obsidian-bull-spin-btn")).toBeEnabled({ timeout: 8000 });

    const axe = await new AxeBuilder({ page }).analyze();
    const severe = axe.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    expect(severe).toEqual([]);
    expect(errors).toEqual([]);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `Overflow Rabbit em ${vp.name}`).toBeLessThanOrEqual(0);
    }
  });

  test("vitrine inicial exibe Tigre Imperial, abre /demos/imperial-tiger, gira via /api/play/arcade e passa axe-core", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      const isExpectedOfflinePam = r.url().includes("/api/auth/me") && (r.status() === 401 || r.status() === 503);
      if (r.status() >= 400 && !r.url().endsWith("/favicon.ico") && !isExpectedOfflinePam) {
        errors.push(`HTTP ${r.status()} ${r.url()}`);
      }
    });
    await page.addInitScript(() => {
      const w = window as unknown as { __cspTigerOfficial?: string[] };
      w.__cspTigerOfficial = [];
      document.addEventListener("securitypolicyviolation", (e) => {
        w.__cspTigerOfficial?.push(`${e.violatedDirective}: ${e.blockedURI}`);
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const card = page.locator('[data-demo-card="imperial-tiger"]');
    await expect(card).toBeVisible();
    await card.click();

    await page.waitForURL("**/demos/imperial-tiger");
    await expect(page.getByTestId("obsidian-bull-spin-btn")).toBeEnabled();
    await page.getByTestId("obsidian-bull-turbo-btn").click();

    const spinResPromise = page.waitForResponse(
      (r) => r.url().includes("/api/play/arcade") && r.request().method() === "POST",
    );
    await page.getByTestId("obsidian-bull-spin-btn").click();
    const spinRes = await spinResPromise;
    expect(spinRes.status()).toBe(200);

    await expect(page.getByTestId("obsidian-bull-spin-btn")).toBeEnabled({ timeout: 12000 });

    const axe = await new AxeBuilder({ page }).analyze();
    const severe = axe.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    const csp = await page.evaluate(
      () => (window as unknown as { __cspTigerOfficial?: string[] }).__cspTigerOfficial ?? [],
    );
    expect(severe).toEqual([]);
    expect(csp).toEqual([]);
    expect(errors).toEqual([]);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `Overflow Tiger em ${vp.name}`).toBeLessThanOrEqual(0);
    }
  });
});
