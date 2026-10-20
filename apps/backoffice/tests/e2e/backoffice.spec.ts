import { expect, test } from "@playwright/test";

test.describe("CORE_ZERO PAM & Back-Office E2E", () => {
  test("Cadastro experimental, cookies HttpOnly, isolamento do player e navegação no Portal PAM", async ({ page }) => {
    await page.goto("/register");
    const uniq = Date.now();
    await page.fill("#reg-email", `e2e.player.${uniq}@lab.igaming.test`);
    await page.fill("#reg-handle", `syn_e2e_${uniq}`);
    await page.fill("#reg-name", "Jogador E2E");
    await page.fill("#reg-year", "1993");
    await page.fill("#reg-pw", "Strong#E2E2026!");
    await page.click('button[type="submit"]');

    await page.waitForURL("**/player");
    await expect(page.getByRole("heading", { name: "Meu Perfil & Verificações" })).toBeVisible();

    // Verifica que tokens HttpOnly NÃO estão expostos em document.cookie
    const clientCookies = await page.evaluate(() => document.cookie);
    expect(clientCookies).not.toContain("igc_access");
    expect(clientCookies).not.toContain("igc_refresh");
    expect(clientCookies).toContain("igc_csrf");

    // Navega para carteira e verifica separação de VCR vs PTS vs estado Financial Core
    await page.click('a[href="/player/wallet"]');
    await page.waitForURL("**/player/wallet");
    await expect(page.getByText("500 VCR")).toBeVisible();
    await expect(page.getByText("0 PTS")).toBeVisible();
    await expect(page.getByText("SIMULATED_PAM_LOCAL").first()).toBeVisible();
    await expect(page.getByText(/Financial Core (DISCONNECTED|UNAVAILABLE|MISCONFIGURED)/).first()).toBeVisible();

    // PLAYER tentando acessar /backoffice é redirecionado de volta para /player
    await page.goto("/backoffice");
    await page.waitForURL("**/player");
  });

  test("Admin navega pelas telas A-K + Rewards, alterna tema e conclui Maker-Checker entre 2 operadores", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.fill("#login-email", "admin.one@lab.igaming.test");
    await page.fill("#login-password", "LabZero#2026!");
    await page.click('button[type="submit"]');

    await page.waitForURL("**/backoffice");
    await expect(page.getByRole("heading", { name: "A. Dashboard Operacional" })).toBeVisible();
    await expect(page.getByText("Status dos Serviços Locais")).toBeVisible();
    await expect(page.getByText("Financial Core (Terminal 1 · Ledger FCRED)")).toBeVisible();
    await expect(page.getByText("SIMULATED_PAM_LOCAL").first()).toBeVisible();

    // Alterna tema escuro/claro
    await page.getByRole("button", { name: "Alternar tema claro e escuro" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    // Navega pelas principais telas do Back-Office
    const routes = [
      ["/backoffice/users", "B. Gerenciamento de Usuários"],
      ["/backoffice/wallets", "C. Consulta de Carteiras Virtuais"],
      ["/backoffice/transactions", "D. Histórico de Transações"],
      ["/backoffice/rounds", "E. Histórico de Rodadas"],
      ["/backoffice/sessions", "F. Monitoramento de Sessões"],
      ["/backoffice/reconciliation", "H. Relatórios de Reconciliação"],
      ["/backoffice/audit", "I. Trilhas de Auditoria"],
      ["/backoffice/rewards", "Rewards Engine Experimental"],
      ["/backoffice/settings", "K. Configurações do Ambiente Experimental"],
      ["/backoffice/permissions", "J. Gerenciamento de Permissões & Aprovações"],
    ] as const;

    for (const [href, heading] of routes) {
      await page.click(`a[href="${href}"]`);
      await page.waitForURL(`**${href}`);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      if (href === "/backoffice/wallets" || href === "/backoffice/reconciliation") {
        await expect(page.getByText(/Financial Core (DISCONNECTED|UNAVAILABLE|MISCONFIGURED|LIVE_FINANCIAL_CORE)/).first()).toBeVisible();
      }
      if (href === "/backoffice/transactions") {
        await expect(page.getByText("Consulta em Tempo Real ao Ledger Financial Core (FCRED)")).toBeVisible();
      }
    }

    // Admin 1 (Maker) vê autoaprovação bloqueada na solicitação apr_seed_001
    await expect(page.getByRole("button", { name: "Autoaprovação Bloqueada" }).first()).toBeDisabled();

    // Sair e logar como Admin 2 (Checker) para aprovar
    await page.getByRole("button", { name: "Encerrar sessão" }).click();
    await page.waitForURL("**/login");

    await page.fill("#login-email", "admin.two@lab.igaming.test");
    await page.fill("#login-password", "LabZero#2026!");
    await page.click('button[type="submit"]');
    await page.waitForURL("**/backoffice");

    await page.click('a[href="/backoffice/permissions"]');
    await page.waitForURL("**/backoffice/permissions");
    await page.getByRole("button", { name: "Aprovar" }).first().click();
    await page.fill("#modal-justification", "Aprovação E2E conferida pelo segundo operador.");
    await page.getByRole("button", { name: "Confirmar ação" }).click();

    await expect(page.getByText("APPROVED").first()).toBeVisible();

    // Verifica integridade da hash chain na tela de Auditoria
    await page.click('a[href="/backoffice/audit"]');
    await page.waitForURL("**/backoffice/audit");
    await page.getByRole("button", { name: "Verificar Integridade Hash Chain" }).click();
    await expect(page.getByText("Cadeia SHA-256 Verificada")).toBeVisible();
  });
});
