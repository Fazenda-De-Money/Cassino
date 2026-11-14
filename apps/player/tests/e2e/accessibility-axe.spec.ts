import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PUBLIC_ROUTES = ["/", "/login", "/catalog", "/simulation", "/simulation/roulette_eu", "/verification"] as const;

test.describe("Auditoria Automatizada WCAG 2.0 A/AA (@axe-core/playwright)", () => {
  test("zero violações críticas/sérias em rotas principais (tema padrão e tema alternado)", async ({ page }) => {
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("main")).toBeVisible();

      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(blocking, `Violações WCAG em ${route} (tema inicial): ${JSON.stringify(blocking)}`).toEqual([]);
    }

    // Alterna tema no cabeçalho e revalida rotas representativas
    await page.goto("/simulation", { waitUntil: "networkidle" });
    const themeBtn = page.getByRole("button", { name: /Ativar tema (claro|escuro)/i });
    await themeBtn.click();
    for (const route of ["/catalog", "/simulation/roulette_eu", "/verification"] as const) {
      await page.goto(route, { waitUntil: "networkidle" });
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(blocking, `Violações WCAG em ${route} (tema alternado): ${JSON.stringify(blocking)}`).toEqual([]);
    }
  });

  test("mobile (390x844), reducedMotion e navegação por teclado sem bloqueios", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();

    await page.goto("/verification", { waitUntil: "networkidle" });
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: /Pular para o conteúdo principal/i });
    await expect(skipLink).toBeFocused();

    const axeMobile = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const blocking = axeMobile.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    expect(blocking, `Violações WCAG mobile /verification: ${JSON.stringify(blocking)}`).toEqual([]);

    // Alterna aba via clique / teclado
    await page.getByRole("tab", { name: /Elegibilidade/i }).click();
    await expect(page.getByText(/Proibido inserir CPF/i)).toBeVisible();

    await context.close();
  });
});
