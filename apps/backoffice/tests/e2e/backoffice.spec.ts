import { expect, test } from "@playwright/test";
import { LAB_DEFAULT_PASSWORD } from "../../src/db/seed";
import { generateTotpCode } from "../../src/lib/security/totp";

test.describe("CORE_ZERO PAM & Back-Office E2E Integrado", () => {
  test("Cadastro experimental, cookies HttpOnly, isolamento do player e carteira FCRED vs PAM local", async ({ page }) => {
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

    const clientCookies = await page.evaluate(() => document.cookie);
    expect(clientCookies).not.toContain("igc_access");
    expect(clientCookies).not.toContain("igc_refresh");
    expect(clientCookies).toContain("igc_csrf");

    await page.click('a[href="/player/wallet"]');
    await page.waitForURL("**/player/wallet");
    await expect(page.getByText("500 VCR")).toBeVisible();
    await expect(page.getByText("0 PTS")).toBeVisible();
    await expect(page.getByText("SIMULATED_PAM_LOCAL").first()).toBeVisible();

    // Sem Financial Core ou com Financial Core ONLINE sem carteira provisionada, jamais fabrica 0 FCRED
    const fcLive = Boolean(process.env.FINANCIAL_CORE_TOKEN_SECRET);
    if (fcLive) {
      await expect(page.getByText("LIVE_FINANCIAL_CORE").first()).toBeVisible();
      await expect(page.getByText("Financial Core ONLINE · Carteira FCRED não provisionada")).toBeVisible();
    } else {
      await expect(page.getByText(/Financial Core (DISCONNECTED|UNAVAILABLE|MISCONFIGURED)/).first()).toBeVisible();
    }

    await page.goto("/backoffice");
    await page.waitForURL("**/player");
  });

  test("Admin valida Dashboard 4 serviços, telas A-K, step-up MFA TOTP obrigatório e Maker-Checker", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.fill("#login-email", "admin.one@lab.igaming.test");
    await page.fill("#login-password", LAB_DEFAULT_PASSWORD);
    await page.click('button[type="submit"]');

    await page.waitForURL("**/backoffice");
    await expect(page.getByRole("heading", { name: "A. Dashboard Operacional" })).toBeVisible();
    await expect(page.getByText("Status dos Serviços Locais")).toBeVisible();
    await expect(page.getByText("Financial Core (Terminal 1 · Ledger FCRED)")).toBeVisible();
    await expect(page.getByText("PAM / Back-Office Local (Terminal 3)")).toBeVisible();
    await expect(page.getByText("Game Engine / RNG (Terminal 2)")).toBeVisible();
    await expect(page.getByText("Payment Simulator (Terminal 4)")).toBeVisible();
    await expect(page.getByText("SIMULATED_PAM_LOCAL").first()).toBeVisible();

    if (process.env.FINANCIAL_CORE_TOKEN_SECRET) {
      await expect(page.getByText("HS256_JWT").first()).toBeVisible();
    }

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
        await expect(
          page.getByText(/LIVE_FINANCIAL_CORE|Financial Core (DISCONNECTED|UNAVAILABLE|MISCONFIGURED)/).first(),
        ).toBeVisible();
      }
      if (href === "/backoffice/transactions") {
        await expect(page.getByText("Consulta em Tempo Real ao Ledger Financial Core (FCRED)")).toBeVisible();
      }
    }

    await expect(page.getByRole("button", { name: "Autoaprovação Bloqueada" }).first()).toBeDisabled();

    // Sair e logar como Admin 2 (Checker) sem MFA -> aprovação crítica exige TOTP
    await page.getByRole("button", { name: "Encerrar sessão" }).click();
    await page.waitForURL("**/login");

    await page.fill("#login-email", "admin.two@lab.igaming.test");
    await page.fill("#login-password", LAB_DEFAULT_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/backoffice");

    await page.click('a[href="/backoffice/permissions"]');
    await page.waitForURL("**/backoffice/permissions");
    await page.getByRole("button", { name: "Aprovar" }).first().click();
    await page.fill("#modal-justification", "Tentativa sem MFA ativo.");
    await page.getByRole("button", { name: "Confirmar ação" }).click();
    await expect(page.getByText("Ative o MFA (TOTP) antes de executar esta operação.")).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();

    // Admin 2 ativa MFA TOTP real em /player/sessions e conclui aprovação Maker-Checker
    await page.click('a[href="/player"]');
    await page.waitForURL("**/player");
    await page.click('a[href="/player/sessions"]');
    await page.waitForURL("**/player/sessions");
    await page.getByRole("button", { name: "Gerar Segredo TOTP" }).click();

    const secretEl = page.locator("form code.font-mono");
    await expect(secretEl).toBeVisible();
    const secret = (await secretEl.innerText()).trim();
    const totp = generateTotpCode(secret);

    await page.getByPlaceholder("Código de 6 dígitos").fill(totp);
    await page.getByRole("button", { name: "Confirmar Ativação MFA" }).click();
    await expect(page.getByText("MFA active").or(page.getByText("MFA ativo nesta conta."))).toBeVisible();

    await page.click('a[href="/backoffice"]');
    await page.waitForURL("**/backoffice");
    await page.click('a[href="/backoffice/permissions"]');
    await page.waitForURL("**/backoffice/permissions");
    await page.getByRole("button", { name: "Aprovar" }).first().click();
    await page.fill("#modal-justification", "Aprovação E2E conferida com MFA TOTP ativo.");
    await page.getByRole("button", { name: "Confirmar ação" }).click();

    await expect(page.getByText("APPROVED").first()).toBeVisible();

    await page.click('a[href="/backoffice/audit"]');
    await page.waitForURL("**/backoffice/audit");
    await page.getByRole("button", { name: "Verificar Integridade Hash Chain" }).click();
    await expect(page.getByText("Cadeia SHA-256 Verificada")).toBeVisible();
  });
});
