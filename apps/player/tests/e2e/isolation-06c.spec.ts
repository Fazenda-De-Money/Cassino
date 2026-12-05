import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PLAYER_ORIGIN = process.env.PLAYER_ORIGIN || "http://player.localhost:3302";
const ADMIN_ORIGIN = process.env.ADMIN_ORIGIN || "http://admin.localhost:3310";
const LAB_PASSWORD = process.env.IGC_LAB_DEFAULT_PASSWORD || "LabZero#2026!";
const SHOT_DIR = path.resolve(process.cwd(), "../../docs/security/screenshots/06c");

function generateSeededTotp(userId: string): string {
  const seed = process.env.IGC_LAB_TOTP_SEED || "CORE_ZERO_LAB_TOTP_V1";
  const key = crypto.createHmac("sha256", seed).update(userId).digest().subarray(0, 20);
  const counter = BigInt(Math.floor(Date.now() / 30_000));
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(counter);
  const hmac = crypto.createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return String(code).padStart(6, "0");
}

async function assertNoSeriousA11y(page: Page, scopeLabel: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const severe = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(severe, `${scopeLabel}: violações WCAG AA graves`).toEqual([]);
}

test.describe("CORE_ZERO 06C — Isolamento Real Browser Cross-Origin (player.localhost vs admin.localhost)", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
  });

  test("Isola cookies host-only, bloqueia cruzamento Player/Admin, impõe MFA e passa axe-core AA", async ({
    browser,
    request,
  }) => {
    test.setTimeout(120_000);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    // 1. Player login page & axe-core AA
    await page.goto(`${PLAYER_ORIGIN}/login`, { waitUntil: "networkidle" });
    await page.screenshot({ path: path.join(SHOT_DIR, "player-login-1440x900.png"), fullPage: true });
    await assertNoSeriousA11y(page, "Player Login");

    // 2. Operador administrativo é recusado no Player
    await page.getByLabel("E-mail sintético").fill("superadmin@lab.igaming.test");
    await page.locator('input[autocomplete="current-password"]').fill(LAB_PASSWORD);
    await page.getByRole("button", { name: /Entrar/i }).click();
    await expect(page.locator('[data-auth-state="INVALID_CREDENTIALS"]')).toBeVisible();

    // 3. Login legítimo do Player em player.localhost:3302
    await page.getByLabel("E-mail sintético").fill("player.alpha@lab.igaming.test");
    await page.locator('input[autocomplete="current-password"]').fill(LAB_PASSWORD);
    await page.getByRole("button", { name: /Entrar/i }).click();
    await page.waitForURL(`${PLAYER_ORIGIN}/wallet`);

    const playerCookies = await ctx.cookies(PLAYER_ORIGIN);
    const pAccess = playerCookies.find((c) => c.name === "cz_player_access");
    const pCsrf = playerCookies.find((c) => c.name === "cz_player_csrf");
    expect(pAccess).toBeTruthy();
    expect(pAccess?.httpOnly).toBe(true);
    expect(pAccess?.domain).toBe("player.localhost");
    expect(pCsrf?.httpOnly).toBe(false);
    expect(playerCookies.some((c) => c.name.startsWith("cz_admin_"))).toBe(false);

    const storageDump = await page.evaluate(() => ({
      ls: JSON.stringify(localStorage),
      ss: JSON.stringify(sessionStorage),
      navLinks: Array.from(document.querySelectorAll("a")).map((a) => a.getAttribute("href") || ""),
    }));
    expect(storageDump.ls).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    expect(storageDump.ss).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    expect(storageDump.navLinks.some((h) => h.includes("/backoffice"))).toBe(false);

    // 4. Mesma instância de browser não acessa admin.localhost/backoffice com cookie do Player; /player e /register são 404
    const legacyPlayerRes = await page.goto(`${ADMIN_ORIGIN}/player`);
    expect(legacyPlayerRes?.status()).toBe(404);
    const legacyRegisterRes = await page.goto(`${ADMIN_ORIGIN}/register`);
    expect(legacyRegisterRes?.status()).toBe(404);

    await page.goto(`${ADMIN_ORIGIN}/backoffice`, { waitUntil: "networkidle" });
    expect(page.url()).toContain(`${ADMIN_ORIGIN}/login`);
    await expect(page.getByRole("heading", { name: "Console Operacional" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "admin-login-1440x900.png"), fullPage: true });
    await assertNoSeriousA11y(page, "Admin Login");

    // 5. Player recusado no Admin
    await page.fill("#admin-email", "player.alpha@lab.igaming.test");
    await page.fill("#admin-password", LAB_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page.getByRole("alert")).toBeVisible();

    // 6. Admin login com open-redirect hostil (?next=//evil.test) exige MFA obrigatório
    await page.goto(`${ADMIN_ORIGIN}/login?next=//evil.test`, { waitUntil: "networkidle" });
    await page.fill("#admin-email", "superadmin@lab.igaming.test");
    await page.fill("#admin-password", LAB_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page.locator("#admin-totp")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "admin-mfa-1440x900.png"), fullPage: true });
    await assertNoSeriousA11y(page, "Admin MFA Step");

    // 7. Submete TOTP válido -> sanitiza //evil.test para /backoffice e grava cookies host-only cz_admin_*
    await page.fill("#admin-totp", generateSeededTotp("usr_superadmin_01"));
    await page.click('button[type="submit"]');
    await page.waitForURL(`${ADMIN_ORIGIN}/backoffice`);
    await expect(page.getByRole("heading", { name: "A. Dashboard Operacional" })).toBeVisible();

    const adminCookies = await ctx.cookies(ADMIN_ORIGIN);
    const aAccess = adminCookies.find((c) => c.name === "cz_admin_access");
    expect(aAccess).toBeTruthy();
    expect(aAccess?.httpOnly).toBe(true);
    expect(aAccess?.domain).toBe("admin.localhost");
    expect(aAccess?.sameSite).toBe("Strict");
    expect(adminCookies.some((c) => c.name.startsWith("cz_player_"))).toBe(false);

    // 8. Screenshots & WCAG AA nos módulos principais e read-only
    await page.screenshot({ path: path.join(SHOT_DIR, "admin-dashboard-1440x900.png"), fullPage: true });
    await assertNoSeriousA11y(page, "Admin Dashboard");

    await page.goto(`${ADMIN_ORIGIN}/backoffice/users`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "B. Gerenciamento de Usuários" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "admin-users-1440x900.png"), fullPage: true });
    await assertNoSeriousA11y(page, "Admin Users");

    await page.goto(`${ADMIN_ORIGIN}/backoffice/audit`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "I. Trilhas de Auditoria" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "admin-audit-1440x900.png"), fullPage: true });
    await assertNoSeriousA11y(page, "Admin Audit");

    await page.goto(`${ADMIN_ORIGIN}/backoffice/catalog`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Catálogo de Modelos (Somente Leitura)" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "admin-catalog-readonly-1440x900.png"), fullPage: true });
    await assertNoSeriousA11y(page, "Admin Catalog ReadOnly");

    // 9. Requisição cross-origin autenticada (player.localhost -> admin.localhost) bloqueada com 403
    const crossOriginLogout = await ctx.request.post(`${ADMIN_ORIGIN}/api/v1/auth/logout`, {
      headers: {
        origin: PLAYER_ORIGIN,
      },
    });
    expect(crossOriginLogout.status()).toBe(403);

    const crossOriginLogin = await request.post(`${ADMIN_ORIGIN}/api/v1/auth/login`, {
      headers: {
        origin: PLAYER_ORIGIN,
      },
      data: { email: "superadmin@lab.igaming.test", password: LAB_PASSWORD },
    });
    expect(crossOriginLogin.status()).toBe(403);

    await ctx.close();
  });
});
