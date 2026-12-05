import { expect, test } from "@playwright/test";
import { LAB_DEFAULT_PASSWORD } from "../../src/db/seed";
import { deriveLabAdminTotpSecret } from "../../src/lib/security/lab-totp-seed";
import { generateTotpCode } from "../../src/lib/security/totp";

test.describe("CORE_ZERO Administração Experimental E2E", () => {
  test("Rotas legadas /register e /player permanecem bloqueadas (404) na origem Admin", async ({ page }) => {
    const regRes = await page.goto("/register");
    expect(regRes?.status()).toBe(404);

    const playerRes = await page.goto("/player");
    expect(playerRes?.status()).toBe(404);
  });

  test("Admin autentica com MFA TOTP obrigatório e navega pelos módulos Back-Office e Read-Only", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.fill("#admin-email", "admin.one@lab.igaming.test");
    await page.fill("#admin-password", LAB_DEFAULT_PASSWORD);
    await page.click('button[type="submit"]');

    await expect(page.locator("#admin-totp")).toBeVisible();
    await page.fill("#admin-totp", generateTotpCode(deriveLabAdminTotpSecret("usr_admin_01")));
    await page.click('button[type="submit"]');

    await page.waitForURL("**/backoffice");
    await expect(page.getByRole("heading", { name: "A. Dashboard Operacional" })).toBeVisible();

    const routes = [
      ["/backoffice/users", "B. Gerenciamento de Usuários"],
      ["/backoffice/wallets", "C. Consulta de Carteiras Virtuais"],
      ["/backoffice/transactions", "D. Histórico de Transações"],
      ["/backoffice/rounds", "E. Histórico de Rodadas"],
      ["/backoffice/sessions", "F. Monitoramento de Sessões"],
      ["/backoffice/reconciliation", "H. Relatórios de Reconciliação"],
      ["/backoffice/audit", "I. Trilhas de Auditoria"],
      ["/backoffice/rewards", "Rewards Engine Experimental"],
      ["/backoffice/catalog", "Catálogo de Modelos (Somente Leitura)"],
      ["/backoffice/content", "Conteúdo & Editorial (Somente Leitura)"],
      ["/backoffice/reports", "Relatórios Sintéticos (Somente Leitura)"],
      ["/backoffice/settings", "K. Configurações do Ambiente Experimental"],
      ["/backoffice/permissions", "J. Gerenciamento de Permissões & Aprovações"],
    ] as const;

    for (const [href, heading] of routes) {
      await page.click(`a[href="${href}"]`);
      await page.waitForURL(`**${href}`);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    }

    await expect(page.getByRole("button", { name: "Autoaprovação Bloqueada" }).first()).toBeDisabled();
    await page.getByRole("button", { name: "Encerrar sessão" }).click();
    await page.waitForURL("**/login");
  });
});
