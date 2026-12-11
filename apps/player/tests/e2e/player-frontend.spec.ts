import { expect, test } from "@playwright/test";

test.describe("Player Frontend CORE_ZERO — E2E Loopback", () => {
  test("1. Fluxo completo de cadastro, sessão, navegação 13 páginas, BOLA, indisponibilidade, renderer e suspensão", async ({
    page,
    request,
  }) => {
    const suffix = Date.now();
    const email = `e2e_player_${suffix}@corezero.local`;
    const handle = `e2e_p_${suffix}`;
    const pass = "LabExperimental#2026!";

    // 1. Isolamento simultâneo: Back-Office (:3105) e Player (:3106) ativos e independentes
    const boHealth = await request.get("http://127.0.0.1:3105/login");
    expect(boHealth.status()).toBe(200);
    const plHealth = await request.get("http://127.0.0.1:3106/api/health");
    expect(plHealth.status()).toBe(200);
    expect((await plHealth.json()).realMoneyActive).toBe(false);

    // 2. Tema inicial escuro, alternância de tema e acessibilidade (skip-link + H1)
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("h1")).toContainText("Visão Experimental");
    await expect(page.getByText(/Ambiente experimental CORE_ZERO/i).first()).toBeVisible();

    await page.getByRole("button", { name: /Ativar tema claro/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: /Ativar tema escuro/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    // 3. Cadastro sintético no PAM (:3105) via BFF do Player (:3106)
    await page.goto("/register");
    await page.getByLabel("Nome", { exact: true }).fill("Participante");
    await page.getByLabel("Sobrenome", { exact: true }).fill("EndToEnd");
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha (mínimo 12 caracteres)").fill(pass);
    await page.getByRole("button", { name: "Criar conta sintética" }).click();

    await page.waitForURL("**/wallet");
    // Financial Core (:18080) offline: nunca exibir 0,00 FCRED nem fabricar saldo
    await expect(page.getByText("0,00 FCRED")).toHaveCount(0);
    await expect(page.getByText(/DISCONNECTED|UNAVAILABLE|MISCONFIGURED/i).first()).toBeVisible();

    // 4. Proteção BOLA cross-account via API BFF
    const bolaRes = await page.request.get("http://127.0.0.1:3106/api/wallet?userId=usr-outro-jogador");
    expect(bolaRes.status()).toBe(403);

    // 5. Navegação nas páginas autenticadas e verificação de histórico
    for (const route of ["/history", "/verification", "/profile", "/settings", "/security", "/help"]) {
      await page.goto(route);
      await expect(page.locator("h1")).toBeVisible();
    }

    // 6. Catálogo experimental + Simulation Studio + PresentationStage (sem near-miss)
    await page.goto("/catalog");
    await expect(page.getByText("Dado Experimental D6")).toBeVisible();
    await expect(page.getByText("DOCUMENTED_FIXTURE").first()).toBeVisible();

    await page.goto("/simulation");
    await expect(page.getByText("Cara ou Coroa Experimental")).toBeVisible();

    await page.goto("/simulation/slots_3x1");
    await expect(page.getByText("Distribuição Analítica de Probabilidades").first()).toBeVisible();
    await page.getByLabel("Cenário de resultado para apresentação").selectOption("2");
    await expect(page.getByText(/Combinação exata: SEVEN \| SEVEN \| SEVEN/i)).toBeVisible();

    await page.goto("/simulation/dice");
    await expect(page.getByText("Face exibida: 6")).toBeVisible();

    await page.goto("/simulation/roulette_eu");
    await expect(page.getByText(/Casa: 0 \(GREEN\)/i)).toBeVisible();

    // 7. Responsividade Mobile (390x844) + reduced-motion
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
    await page.getByRole("button", { name: "Abrir menu de navegação" }).click();
    await expect(page.getByRole("link", { name: "Carteira FCRED" })).toBeVisible();

    // 8. Suspensão voluntária revoga sessão e impede novo login
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/settings");
    await page.getByRole("button", { name: "Suspensão voluntária" }).click();
    await page.getByRole("button", { name: "Confirmar ação" }).click();
    await page.waitForURL("**/login");

    await page.getByLabel("E-mail sintético").fill(email);
    await page.getByLabel("Senha").fill(pass);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
  });
});
