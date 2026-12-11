import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

const SHOT_DIR = path.resolve(process.cwd(), "../../docs/player/screenshots/05c");
const VIDEO_DIR = path.resolve(process.cwd(), "../../docs/player/evidence/05c");
const BACKOFFICE_HTML = path.resolve(
  process.cwd(),
  "../../docs/backoffice/visual-proposal-05c/index.html",
);

const ROUTES_PUBLIC = [
  { slug: "home", path: "/" },
  { slug: "catalog", path: "/catalog" },
  { slug: "login", path: "/login" },
  { slug: "register", path: "/register" },
  { slug: "recover", path: "/recover" },
  { slug: "storybook", path: "/storybook" },
] as const;

const ROUTES_AUTH = [
  { slug: "profile", path: "/profile" },
  { slug: "settings", path: "/settings" },
  { slug: "security", path: "/security" },
] as const;

test.describe("CORE_ZERO 05C — Player Esmeralda, Identidade & Storybook", () => {
  test("1. Fluxos reais de Catalogo, Cadastro, Login (9 estados), Conta, Recover e Storybook", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    const suffix = Date.now();
    const email = `p05c_${suffix}@exemplo.test`;
    const pass = "EsmeraldaLab#2026!";

    // Catalogo: busca sem acento, limpar filtros e detalhes matematicos
    await page.goto("/catalog", { waitUntil: "load" });
    await expect(page.locator("[data-catalog-card]")).toHaveCount(4);
    await page.getByLabel("Buscar modelo ou regra").fill("europeia");
    await expect(page.locator("[data-catalog-card]")).toHaveCount(1);
    await page.getByRole("button", { name: "Limpar filtros" }).click();
    await expect(page.locator("[data-catalog-card]")).toHaveCount(4);
    await page.locator('[data-catalog-card="dice"] summary').click();
    await expect(page.locator('[data-catalog-card="dice"]').getByText(/SpecDigest/i)).toBeVisible();

    // Cadastro: validacao inline, zero seletor admin, criacao real e confirmacao local
    await page.goto("/register", { waitUntil: "load" });
    await page.getByRole("button", { name: "Criar conta sintética" }).click();
    await expect(page.getByText(/Aceite os termos do laboratório/i)).toBeVisible();
    await expect(page.getByRole("combobox", { name: /papel|role/i })).toHaveCount(0);

    await page.getByLabel("Nome", { exact: true }).fill("Participante");
    await page.getByLabel("Sobrenome", { exact: true }).fill(`Teste${suffix}`);
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha (mínimo 12 caracteres)").fill(pass);
    await page.getByLabel("Confirmar senha").fill(pass);
    await page.getByLabel(/Aceito os termos do ambiente experimental/i).check();
    await page.getByRole("button", { name: "Criar conta sintética" }).click();
    await expect(page.locator('[data-register-state="CONFIRMED"]')).toBeVisible();
    await expect(page.getByRole("button", { name: /Reenvio disponível em/i })).toBeDisabled();

    // Login: testar estados reais e de erro isolados sem cookies previos
    await ctx.clearCookies();
    await page.goto("/login?reason=session_expired", { waitUntil: "load" });
    await expect(page.locator('[data-auth-state="SESSION_EXPIRED"]')).toBeVisible();

    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator('[data-auth-state="INVALID_INPUT"]')).toBeVisible();

    await page.getByLabel("E-mail sintético").fill(email);
    await page.getByLabel("Senha").fill("SenhaErrada#999");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator('[data-auth-state="INVALID_CREDENTIALS"]')).toBeVisible();

    await page.route("**/api/auth/login", (route) =>
      route.fulfill({ status: 429, contentType: "application/json", body: '{"error":{"message":"Rate limited"}}' }),
    );
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator('[data-auth-state="RATE_LIMITED"]')).toBeVisible();
    await page.unroute("**/api/auth/login");

    await page.route("**/api/auth/login", (route) =>
      route.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"message":"Offline"}}' }),
    );
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator('[data-auth-state="NETWORK_ERROR"]')).toBeVisible();
    await page.unroute("**/api/auth/login");

    // Toggle mostrar/ocultar senha + login real bem-sucedido + zero tokens em localStorage
    await page.getByRole("button", { name: "Mostrar caracteres digitados" }).click();
    await expect(page.getByLabel("Senha")).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Ocultar caracteres digitados" }).click();
    await page.getByLabel("Senha").fill(pass);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL("**/wallet");
    const lsKeys = await page.evaluate(() => Object.keys(window.localStorage));
    expect(lsKeys.some((k) => /token|jwt|session/i.test(k))).toBe(false);

    // Home autenticado, Perfil, Preferencias e Seguranca + logout
    await page.goto("/", { waitUntil: "load" });
    await expect(page.getByRole("link", { name: /Minha conta:/i })).toBeVisible();
    await page.goto("/profile", { waitUntil: "load" });
    await page.getByLabel("Nome de exibição").fill(`Editado ${suffix}`);
    await page.getByRole("button", { name: "Salvar perfil" }).click();
    await expect(page.getByText("Perfil salvo com sucesso")).toBeVisible();

    await page.goto("/settings", { waitUntil: "load" });
    await expect(page.getByText("Limites de Utilização (FCRED)")).toBeVisible();

    await page.goto("/security", { waitUntil: "load" });
    await expect(page.getByText(/Sessões Ativas/i)).toBeVisible();
    await page.getByRole("button", { name: "Encerrar sessão atual" }).click();
    await page.waitForURL("**/login");

    // Recuperacao de acesso: 6 estados e higienizacao de ?token=
    await page.goto("/recover", { waitUntil: "load" });
    await page.getByLabel("E-mail sintético cadastrado").fill(email);
    await page.getByRole("button", { name: "Solicitar instruções" }).click();
    await expect(page.locator('[data-recovery-state="instructions"]')).toBeVisible();

    await page.goto("/recover?status=expired", { waitUntil: "load" });
    await expect(page.locator('[data-recovery-state="invalid_link"]')).toBeVisible();

    await page.goto("/recover?token=tok_secreto_oculto_999", { waitUntil: "load" });
    await expect(page.locator('[data-recovery-state="reset"]')).toBeVisible();
    expect(page.url()).not.toContain("token=");
    expect(await page.locator("body").innerText()).not.toContain("tok_secreto_oculto_999");

    // Storybook: 11 categorias e interacoes
    await page.goto("/storybook", { waitUntil: "load" });
    await page.getByRole("button", { name: "Abrir modal de confirmação" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Disparar Sucesso" }).click();
    await expect(page.getByText("Operação confirmada").first()).toBeVisible();
    await page.getByLabel("Explicar créditos FCRED").focus();
    await expect(page.getByRole("tooltip")).toBeVisible();

    await ctx.close();
  });

  test("2. Screenshots 4 resolucoes, Axe-core Escuro/Claro e Video curto", async ({ browser }) => {
    test.setTimeout(240_000);
    const capture = process.env.CAPTURE_05C === "1";
    if (capture) {
      fs.mkdirSync(SHOT_DIR, { recursive: true });
      fs.mkdirSync(VIDEO_DIR, { recursive: true });
    }

    // Criar usuario autenticado uma vez para capturar /profile, /settings, /security autenticadas
    const authCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const authPage = await authCtx.newPage();
    const s = Date.now();
    await authPage.goto("/register", { waitUntil: "load" });
    await authPage.getByLabel("Nome", { exact: true }).fill("Visual");
    await authPage.getByLabel("Sobrenome", { exact: true }).fill(`Estudio${s}`);
    await authPage.getByLabel("E-mail", { exact: true }).fill(`v05c_${s}@exemplo.test`);
    await authPage.getByLabel("Senha (mínimo 12 caracteres)").fill("EsmeraldaVisual#26!");
    await authPage.getByLabel("Confirmar senha").fill("EsmeraldaVisual#26!");
    await authPage.getByLabel(/Aceito os termos do ambiente experimental/i).check();
    await authPage.getByRole("button", { name: "Criar conta sintética" }).click();
    await expect(authPage.locator('[data-register-state="CONFIRMED"]')).toBeVisible();
    await authPage.goto("/profile", { waitUntil: "load" });
    const birthYearInput = authPage.getByLabel("Ano de nascimento");
    if (await birthYearInput.isVisible()) {
      await birthYearInput.fill("1995");
      await authPage.getByRole("button", { name: "Confirmar e continuar" }).click();
      await expect(birthYearInput).toBeHidden();
    }
    const storageState = await authCtx.storageState();
    await authCtx.close();

    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, storageState });
      const page = await ctx.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(String(e)));

      for (const route of [...ROUTES_PUBLIC, ...ROUTES_AUTH]) {
        await page.goto(route.path, { waitUntil: "load" });
        await expect(page.locator("h1").first()).toBeVisible();
        if (route.slug === "catalog") {
          await expect(page.locator("[data-catalog-card]")).toHaveCount(4);
        } else if (route.slug === "profile") {
          await expect(page.getByText("Avatar e Identidade Local")).toBeVisible();
        } else if (route.slug === "settings") {
          await expect(page.getByText("Limites de Utilização (FCRED)")).toBeVisible();
        } else if (route.slug === "security") {
          await expect(page.getByText("Alterar Senha")).toBeVisible();
        }
        await page.waitForTimeout(120);
        const check = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          cw: document.documentElement.clientWidth,
          asides: document.querySelectorAll("aside").length,
          brokenImgs: Array.from(document.querySelectorAll("img")).filter((i) => !i.complete || i.naturalWidth === 0).length,
        }));
        expect(check.sw, `${route.path} ${vp.width} overflow`).toBeLessThanOrEqual(check.cw);
        expect(check.asides, `${route.path} aside`).toBe(0);
        expect(check.brokenImgs, `${route.path} broken imgs`).toBe(0);

        if (capture) {
          await page.screenshot({ path: path.join(SHOT_DIR, `${route.slug}-${vp.width}x${vp.height}.png`) });
        }

        if (vp.width === 1440) {
          const axeDark = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
          expect(axeDark.violations.filter((v) => v.impact === "critical" || v.impact === "serious"), `${route.path} dark axe`).toEqual([]);
          await page.getByRole("button", { name: "Ativar tema claro" }).click();
          await page.waitForTimeout(300);
          const axeLight = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
          expect(axeLight.violations.filter((v) => v.impact === "critical" || v.impact === "serious"), `${route.path} light axe`).toEqual([]);
          await page.getByRole("button", { name: "Ativar tema escuro" }).click();
          await page.waitForTimeout(200);
        }
      }
      expect(pageErrors).toEqual([]);
      await ctx.close();
    }

    if (capture) {
      // Backoffice proposta visual independente + Video curto de navegacao
      const boCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const boPage = await boCtx.newPage();
      await boPage.goto(`file://${BACKOFFICE_HTML}`);
      await boPage.screenshot({ path: path.join(SHOT_DIR, "backoffice-proposal-1440x900.png"), fullPage: true });
      await boCtx.close();

      const framesListPath = path.join(VIDEO_DIR, "frames.txt");
      const frameEntries = [
        "home-1280x720.png",
        "catalog-1280x720.png",
        "register-1280x720.png",
        "login-1280x720.png",
        "recover-1280x720.png",
        "profile-1280x720.png",
        "settings-1280x720.png",
        "security-1280x720.png",
        "storybook-1280x720.png",
      ]
        .map((name) => `file '${path.join(SHOT_DIR, name)}'\nduration 1.6`)
        .join("\n");
      fs.writeFileSync(framesListPath, `${frameEntries}\nfile '${path.join(SHOT_DIR, "storybook-1280x720.png")}'\n`);
      const outWebm = path.join(VIDEO_DIR, "emerald-05c-walkthrough-1280x720.webm");
      execFileSync(
        "ffmpeg",
        ["-y", "-f", "concat", "-safe", "0", "-i", framesListPath, "-vf", "fps=15,format=yuv420p", "-c:v", "libvpx-vp9", "-b:v", "700k", outWebm],
        { stdio: "pipe" },
      );
      fs.unlinkSync(framesListPath);
      expect(fs.existsSync(outWebm)).toBe(true);
    }
  });
});
