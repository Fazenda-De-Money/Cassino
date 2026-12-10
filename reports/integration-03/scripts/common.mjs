// INTEGRATION-03 — utilitários E2E contra a stack descartável loopback (:4122 Player, :4123 Backoffice).
// Nunca imprime senha, TOTP, token ou chave. Campos sensíveis são mascarados antes de qualquer gravação de vídeo.
import crypto from 'node:crypto'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { DatabaseSync } from 'node:sqlite';
export const { chromium } = await import('/home/curto-circuito/Documentos/DEV/Cassino-integration-03/apps/player/node_modules/playwright/index.mjs');
export const PL = 'http://127.0.0.1:4122', BO = 'http://127.0.0.1:4123';
export const S = '/home/curto-circuito/Documentos/DEV/.cassino-integration-03-stack';
export const MEDIA = `${S}/media`; export const EVID = '/home/curto-circuito/Documentos/DEV/Cassino-integration-03/reports/integration-03/evidence';
for (const d of [`${MEDIA}/videos/.tmp`, `${MEDIA}/screenshots`, EVID]) fs.mkdirSync(d, { recursive: true });
export const env = Object.fromEntries(fs.readFileSync(S + '/secrets.env', 'utf8').trim().split('\n').map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const stack = (...a) => execFileSync(`${S}/stack.sh`, a, { stdio: 'ignore' });
export const waitUp = async (url, up = true) => { for (let i = 0; i < 90; i++) { const ok = await fetch(url).then(r => r.ok).catch(() => false); if (ok === up) return true; await sleep(500); } return false; };
export const pamDb = () => new DatabaseSync(S + '/pam/pam.db', { readOnly: true });
export const q = (sql, ...a) => { const d = pamDb(); try { return d.prepare(sql).all(...a); } finally { d.close(); } };

export function recorder(suite) {
  const results = [];
  const rec = (id, flow, ok, detail = '') => { results.push({ id, flow, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${id} ${flow} — ${detail}`); };
  const save = () => { fs.writeFileSync(`${EVID}/e2e-${suite}.json`, JSON.stringify({ generatedAt: new Date().toISOString(), suite, results }, null, 2)); return results.filter(r => !r.ok).length; };
  return { results, rec, save };
}

const usedStep = {};
export async function totp(email) {
  const u = q('SELECT id FROM users WHERE email=?', email)[0];
  let step = Math.floor(Date.now() / 30000);
  while (usedStep[email] === step || 30 - (Date.now() / 1000) % 30 < 3) { await sleep(1000); step = Math.floor(Date.now() / 30000); }
  usedStep[email] = step;
  const key = crypto.createHmac('sha256', env.IGC_LAB_TOTP_SEED).update(u.id).digest().subarray(0, 20);
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(step)); const h = crypto.createHmac('sha1', key).update(ctr).digest(), o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}

/** Contexto com vídeo; máscara visual em todo input (senha/TOTP/código) — o valor nunca aparece no quadro. */
export async function session(browser, { video, viewport = { width: 1366, height: 820 }, extra = {} } = {}) {
  const ctx = await browser.newContext({ viewport, ...(video ? { recordVideo: { dir: `${MEDIA}/videos/.tmp`, size: viewport } } : {}), acceptDownloads: true, ...extra });
  await ctx.addInitScript(() => {
    const css = 'input[type=password],input[autocomplete=one-time-code],input[inputmode=numeric],input[placeholder*="TOTP"],input[placeholder="000000"],input[placeholder*="Código"]{-webkit-text-security:disc!important}';
    const add = () => { if (document.head && !document.getElementById('__mask')) { const s = document.createElement('style'); s.id = '__mask'; s.textContent = css; document.head.appendChild(s); } };
    add(); document.addEventListener('DOMContentLoaded', add);
  });
  const p = await ctx.newPage();
  const shot = (name, full = false) => p.screenshot({ path: `${MEDIA}/screenshots/${name}.png`, fullPage: full });
  const caption = async (text) => { await p.evaluate(t => { let d = document.getElementById('__cap'); if (!d) { d = document.createElement('div'); d.id = '__cap'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:fixed;z-index:99999;left:12px;bottom:12px;padding:8px 14px;border-radius:10px;background:#0b1411e6;color:#f5f7f4;font:600 14px system-ui;border:1px solid #10c27a;pointer-events:none'; document.body.appendChild(d); } d.textContent = t; }, text).catch(() => {}); await sleep(900); };
  const finish = async (file) => { const v = p.video(); await ctx.close(); if (v && file) fs.renameSync(await v.path(), `${MEDIA}/videos/${file}`); };
  return { ctx, p, shot, caption, finish };
}

export async function adminLogin({ ctx, p }, email) {
  await ctx.clearCookies();
  await p.goto(BO + '/login', { waitUntil: 'networkidle' });
  await p.getByPlaceholder('E-mail corporativo').fill(email); await p.getByPlaceholder('Senha administrativa').fill(env.IGC_LAB_DEFAULT_PASSWORD);
  await p.locator('button[type=submit]').first().click();
  await p.getByPlaceholder('Código TOTP (6 dígitos)').fill(await totp(email));
  await Promise.all([p.waitForURL(u => u.pathname.startsWith('/backoffice'), { timeout: 20000 }), p.getByRole('button', { name: /Confirmar/ }).click()]);
}

export async function playerLogin({ p }, email) {
  await p.goto(PL + '/login', { waitUntil: 'networkidle' });
  await p.getByPlaceholder('E-mail', { exact: true }).fill(email); await p.getByPlaceholder('Senha', { exact: true }).fill(env.IGC_LAB_DEFAULT_PASSWORD);
  await Promise.all([p.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20000 }), p.locator('button[type=submit]').first().click()]);
}

export async function playerLogout({ p }) {
  const r = await p.evaluate(async () => { const csrf = document.cookie.split('; ').find(c => c.startsWith('cz_player_csrf='))?.split('=')[1] ?? ''; return (await fetch('/api/auth/logout', { method: 'POST', headers: { 'x-csrf-token': decodeURIComponent(csrf) } })).status; });
  await p.goto(PL + '/', { waitUntil: 'networkidle' });
  return r;
}

/** fetch na origem da página atual com CSRF double-submit (admin ou player). */
export const api = (p, path, init = {}, cookie = 'cz_admin_csrf') => p.evaluate(async ([path, init, cookie]) => { const csrf = document.cookie.split('; ').find(c => c.startsWith(cookie + '='))?.split('=')[1] ?? ''; const r = await fetch(path, { ...init, headers: { 'content-type': 'application/json', 'x-csrf-token': decodeURIComponent(csrf), ...(init.headers || {}) } }); return { s: r.status, j: await r.json().catch(() => null) }; }, [path, init, cookie]);
