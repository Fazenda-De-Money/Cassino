// Vídeo 06 — MFA administrativo (TOTP mascarado) e matriz de permissões V2 exercida pela API real.
import fs from 'node:fs';
import { BO, EVID, adminLogin, api, chromium, env, q, recorder, session, sleep, totp } from './common.mjs';
const { rec, save } = recorder('06-mfa-permissions');
const b = await chromium.launch({ channel: 'chrome' });
const s = await session(b, { video: true }); const { p } = s;
const IDS = { SUPPORT: 'support@lab.igaming.test', FINANCIAL_ANALYST: 'finance@lab.igaming.test', SECURITY_ANALYST: 'security@lab.igaming.test', COMPLIANCE: 'compliance@lab.igaming.test', ADMIN: 'admin.one@lab.igaming.test', SUPER_ADMIN: 'superadmin@lab.igaming.test' };
// [rótulo, método, rota, corpo, papéis que DEVEM ter acesso (contrato V2)]
const MATRIX = [
  ['CMS leitura', 'GET', '/api/v1/admin/content/items', null, ['COMPLIANCE', 'ADMIN', 'SUPER_ADMIN']],
  ['CMS rascunho', 'POST', '/api/v1/admin/content/items', { type: 'notice', title: 'Matriz', position: 9, payload: { text: 'Aviso institucional de matriz', tone: 'info' } }, ['ADMIN', 'SUPER_ADMIN']],
  ['Analytics leitura', 'GET', '/api/v1/admin/analytics/summary?range=today', null, ['FINANCIAL_ANALYST', 'SECURITY_ANALYST', 'COMPLIANCE', 'ADMIN', 'SUPER_ADMIN']],
  ['Monitoramento', 'GET', '/api/v1/admin/analytics/monitoring', null, ['FINANCIAL_ANALYST', 'SECURITY_ANALYST', 'COMPLIANCE', 'ADMIN', 'SUPER_ADMIN']],
  ['Relatório exportação CSV', 'GET', '/api/v1/admin/reports/export?report=access&range=today', null, ['SUPER_ADMIN']],
  ['Suporte fila', 'GET', '/api/v1/admin/support/tickets', null, ['SUPPORT', 'SECURITY_ANALYST', 'COMPLIANCE', 'ADMIN', 'SUPER_ADMIN']],
  ['Auditoria', 'GET', '/api/v1/admin/audit', null, null],
  ['Permissões leitura', 'GET', '/api/v1/admin/permissions', null, null],
];
const matrix = [];
try {
  // 1) Login com MFA — TOTP mascarado na tela
  await p.goto(BO + '/login', { waitUntil: 'networkidle' }); await s.caption('1. Login administrativo com MFA (código mascarado)');
  await p.getByPlaceholder('E-mail corporativo').fill(IDS.SUPPORT); await p.getByPlaceholder('Senha administrativa').fill(env.IGC_LAB_DEFAULT_PASSWORD);
  await p.locator('button[type=submit]').first().click();
  await p.getByPlaceholder('Código TOTP (6 dígitos)').fill('000000'); await p.getByRole('button', { name: /Confirmar/ }).click(); await sleep(1500);
  const wrong = await p.getByText(/inválid|incorret|falh/i).first().isVisible().catch(() => false);
  rec('MFA-01', 'TOTP incorreto é recusado', wrong && p.url().includes('/login'), 'permanece no login');
  await s.shot('06-01-totp-incorreto');
  const code = await totp(IDS.SUPPORT);
  await p.getByPlaceholder('Código TOTP (6 dígitos)').fill(code);
  await Promise.all([p.waitForURL(u => u.pathname.startsWith('/backoffice'), { timeout: 20000 }), p.getByRole('button', { name: /Confirmar/ }).click()]);
  const me = await api(p, '/api/v1/auth/me'); const meTxt = JSON.stringify(me.j ?? {});
  rec('MFA-02', 'TOTP correto conclui o login com sessão MFA verificada', p.url().includes('/backoffice') && me.s === 200 && /"mfa(Verified|_verified)":(true|1)/.test(meTxt), meTxt.match(/"mfa[A-Za-z_]*":[a-z0-9]+/g)?.join(' ') ?? `HTTP ${me.s}`);
  await s.caption('2. Sessão SUPPORT: menu só com o permitido'); await s.shot('06-02-menu-support');
  const nav = await p.locator('nav a').allInnerTexts();
  rec('MFA-03', 'menu do SUPPORT não mostra CMS nem Analytics', !nav.some(t => /Conteúdo|Analytics/.test(t)) && nav.some(t => /Suporte/.test(t)), nav.join(' | ').slice(0, 120));
  // replay do mesmo código em nova sessão
  await s.ctx.clearCookies(); await p.goto(BO + '/login', { waitUntil: 'networkidle' });
  await p.getByPlaceholder('E-mail corporativo').fill(IDS.SUPPORT); await p.getByPlaceholder('Senha administrativa').fill(env.IGC_LAB_DEFAULT_PASSWORD);
  await p.locator('button[type=submit]').first().click();
  await p.getByPlaceholder('Código TOTP (6 dígitos)').fill(code); await p.getByRole('button', { name: /Confirmar/ }).click(); await sleep(1500);
  rec('MFA-04', 'reuso do mesmo código TOTP é recusado (anti-replay)', p.url().includes('/login'), 'bloqueado');
  const enc = q("SELECT COUNT(*) n FROM users WHERE mfa_enabled=1 AND mfa_secret_enc NOT LIKE 'enc:v1:%'")[0].n;
  rec('MFA-05', 'todo segredo MFA em repouso está cifrado (AES-256-GCM, enc:v1)', enc === 0, `não cifrados=${enc}`);

  // 2) Matriz V2 pela API real, uma identidade por vez
  await s.caption('3. Matriz de permissões V2 exercida pela API');
  for (const [role, email] of Object.entries(IDS)) {
    await adminLogin(s, email);
    for (const [label, method, path, body, allowed] of MATRIX) {
      const r = await api(p, path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
      const ok = r.s < 400; const expect = allowed ? allowed.includes(role) : null;
      matrix.push({ role, label, method, path: path.split('?')[0], status: r.s, allowed: ok, expected: expect });
      if (expect !== null) rec(`PERM-${role}-${label}`.replace(/\s+/g, '_'), `${role} ${allowed.includes(role) ? 'pode' : 'não pode'}: ${label}`, ok === expect, `HTTP ${r.s}`);
    }
  }
  fs.writeFileSync(`${EVID}/permissions-matrix-live.json`, JSON.stringify(matrix, null, 2));
  await adminLogin(s, IDS.SUPER_ADMIN);
  await p.goto(BO + '/backoffice/permissions', { waitUntil: 'networkidle' }); await s.caption('4. Permissões V2 (39) e aprovações maker-checker'); await sleep(1200); await s.shot('06-03-permissoes-v2', true);
  const perms = await api(p, '/api/v1/admin/permissions');
  const total = JSON.stringify(perms.j ?? {}).match(/"admin:[a-z_]+:[a-z_]+"|"pam:[a-z_]+:[a-z_]+"/g);
  const grants = q('SELECT COUNT(*) n FROM role_permissions')[0].n; const perm = q('SELECT COUNT(DISTINCT permission) n FROM role_permissions')[0].n;
  rec('PERM-TOTAL', 'baseline V2 ativa na stack (142 grants, 39 permissões concedidas)', grants === 142 && perm === 39, `grants=${grants} permissões=${perm}`);
  const rp = await api(p, '/api/v1/admin/permissions', { method: 'PATCH', body: JSON.stringify({ role: 'SUPPORT', permission: 'admin:analytics:read', grant: true, justification: 'Teste de segregação estática' }) });
  rec('PERM-SEG', 'segregação estática recusa conceder analytics ao SUPPORT', rp.s >= 400, `HTTP ${rp.s} ${rp.j?.error?.code ?? ''}`);
  // Limpeza: aprovações pendentes de execuções anteriores (antes da correção do teto) são rejeitadas por outro admin.
  const pend = q("SELECT id FROM approval_requests WHERE status='PENDING' AND action_type='ROLE_PERMISSION_UPDATE'");
  if (pend.length) { await adminLogin(s, IDS.ADMIN); for (const a of pend) { const r = await api(p, `/api/v1/admin/approvals/${a.id}/reject`, { method: 'POST', body: JSON.stringify({ note: 'Rejeitada: viola o teto estático (SUPPORT sem analytics)' }) }); rec(`APR-${a.id.slice(-6)}`, 'aprovação indevida pendente rejeitada por outro administrador', r.s === 200, `HTTP ${r.s}`); } }
  void total;
} catch (e) { rec('MFA-ERR', 'fluxo MFA/permissões', false, String(e).slice(0, 300)); await s.shot('06-zz-erro', true).catch(() => {}); }
await s.finish('06-mfa-e-permissoes.webm'); await b.close();
const f = save(); console.log(f ? `${f} FALHAS` : 'OK'); process.exit(f ? 1 : 0);
