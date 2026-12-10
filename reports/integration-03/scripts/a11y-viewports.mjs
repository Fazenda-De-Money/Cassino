// Acessibilidade: 10 viewports × páginas Player e Backoffice (axe WCAG 2.1 A/AA), overflow, erros de página e foco por teclado.
import fs from 'node:fs';
import { BO, EVID, MEDIA, PL, adminLogin, chromium, playerLogin, session } from './common.mjs';
const AxeBuilder = (await import('/home/curto-circuito/Documentos/DEV/Cassino-integration-03/apps/player/node_modules/@axe-core/playwright/dist/index.mjs')).default;
const VPS = [[320, 568], [360, 740], [375, 667], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800], [1366, 768], [1920, 1080]];
const b = await chromium.launch({ channel: 'chrome' });
const pa = await session(b); await playerLogin(pa, 'player.alpha@lab.igaming.test'); const plState = await pa.ctx.storageState(); await pa.ctx.close();
const ad = await session(b); await adminLogin(ad, 'superadmin@lab.igaming.test'); const boState = await ad.ctx.storageState(); await ad.ctx.close();
const PAGES = [
  [PL, '/', null], [PL, '/catalog', null], [PL, '/login', null], [PL, '/ajuda', null],
  [PL, '/account/support', plState], [PL, '/account/support/new', plState], [PL, '/account/notifications', plState], [PL, '/account/preferences', plState], [PL, '/account/privacy', plState], [PL, '/account/profile', plState],
  [BO, '/backoffice/support', boState], [BO, '/backoffice/content', boState], [BO, '/backoffice/reports', boState], [BO, '/login', null],
];
const rows = [];
for (const [w, h] of VPS) for (const [base, path, state] of PAGES) {
  const c = await b.newContext({ viewport: { width: w, height: h }, ...(state ? { storageState: state } : {}) }); const p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await p.goto(base + path, { waitUntil: 'networkidle' }); await p.waitForTimeout(400);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const ax = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = ax.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
  // teclado: 6 Tabs devem levar o foco a elementos visíveis com indicador
  const focus = [];
  for (let i = 0; i < 6; i++) { await p.keyboard.press('Tab'); focus.push(await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return 'body'; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return (r.width > 0 && r.height > 0 ? 'vis' : 'hid') + ((cs.outlineStyle !== 'none' && cs.outlineWidth !== '0px') || cs.boxShadow !== 'none' ? '+ring' : ''); })); }
  rows.push({ viewport: `${w}x${h}`, app: base === PL ? 'player' : 'backoffice', path, overflowPx: ov, axeSeriousCritical: bad.map(v => `${v.id}(${v.nodes.length})`), axeTotal: ax.violations.length, axeOther: ax.violations.filter(v => !bad.includes(v)).map(v => `${v.id}:${v.impact}`), pageErrors: errs, redirectedToLogin: p.url().includes('/login') && !path.includes('/login'), focus });
  if ((w === 390 || w === 1366) && ['/account/support/new', '/backoffice/reports', '/backoffice/support', '/account/notifications'].includes(path)) await p.screenshot({ path: `${MEDIA}/screenshots/a11y-${w}x${h}${path.replaceAll('/', '_')}.png` });
  await c.close();
}
fs.writeFileSync(`${EVID}/a11y-viewports.json`, JSON.stringify(rows, null, 1));
const issues = rows.filter(r => r.overflowPx > 0 || r.axeSeriousCritical.length || r.pageErrors.length || r.redirectedToLogin);
for (const r of issues) console.log('ISSUE', JSON.stringify(r));
console.log('linhas', rows.length, 'com problema', issues.length, 'foco invisível', rows.filter(r => r.focus.some(f => f.startsWith('hid'))).length);
await b.close();
