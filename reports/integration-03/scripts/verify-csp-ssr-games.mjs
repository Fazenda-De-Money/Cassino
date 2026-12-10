// Verificação integrada ao vivo: CSP com nonce, SSR sem bailout, bundle público sem admin, 15 demos autorizadas, bloqueios, auditoria e PAM V2.
import fs from 'node:fs';
import path from 'node:path';
import { BO, EVID, PL, adminLogin, api, chromium, playerLogin, q, session } from './common.mjs';

const R = '/home/curto-circuito/Documentos/DEV/Cassino-integration-03';
const AUTHORIZED_DEMOS = [
  '/jogos/aviador-esmeralda', '/demos/obsidian-bull', '/demos/guardian-lynx', '/demos/jade-hare',
  '/demos/lunar-rabbit', '/demos/imperial-tiger', '/demos/mines', '/demos/wheel', '/demos/jackpot',
  '/simulation/roulette_eu', '/simulation/slots_3x1', '/simulation/dice', '/simulation/coinflip',
  '/simulation/plinko', '/simulation/limbo',
];
const BLOCKED_PAGES = [
  '/jogos/arcade/plinko', '/jogos/arcade/lines', '/jogos/arcade/ways',
  '/jogos/arcade/cluster', '/jogos/arcade/scatter', '/jogos/arcade/parol-nights',
  '/demos/crash', '/jogos/pg',
];

function extractScriptNonce(csp) {
  const m = /script-src[^;]*'nonce-([^']+)'/i.exec(csp || '');
  return m ? m[1] : null;
}

const cspHeaderChecks = [];
for (const url of [PL + '/', PL + '/ajuda', BO + '/login']) {
  const r1 = await fetch(url, { cache: 'no-store' });
  const r2 = await fetch(url, { cache: 'no-store' });
  const csp1 = r1.headers.get('content-security-policy') || '';
  const csp2 = r2.headers.get('content-security-policy') || '';
  const n1 = extractScriptNonce(csp1);
  const n2 = extractScriptNonce(csp2);
  const scriptSrc1 = (/script-src[^;]*/i.exec(csp1) || [''])[0];
  cspHeaderChecks.push({
    url: url.replace(/^https?:\/\/[^/]+/, ''),
    status: [r1.status, r2.status],
    hasNonce: Boolean(n1 && n2),
    distinctNonces: Boolean(n1 && n2 && n1 !== n2),
    noUnsafeInlineInScriptSrc: !scriptSrc1.includes("'unsafe-inline'"),
  });
}

const ssrChecks = [];
for (const pth of ['/', '/catalog', '/ajuda', '/login']) {
  const res = await fetch(PL + pth, { cache: 'no-store' });
  const html = await res.text();
  ssrChecks.push({
    path: pth,
    status: res.status,
    noBailout: !html.includes('BAILOUT_TO_CLIENT_SIDE_RENDERING'),
    hasContent: html.length > 2000 && (!['/','/catalog'].includes(pth) || html.includes('Aviador Esmeralda')),
  });
}

// Verificar chunks públicos do Player sem código administrativo
const chunksDir = path.join(R, 'apps/player/.next/static/chunks');
const forbidden = ['/backoffice/content', 'BannerPreview', 'ReportsPanel', 'admin:content:write', 'admin:analytics:export', 'PAM_INTERNAL_BFF_SECRET'];
const bundleLeaks = [];
const walk = (d) => {
  for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (ent.name.endsWith('.js')) {
      const txt = fs.readFileSync(full, 'utf8');
      for (const term of forbidden) if (txt.includes(term)) bundleLeaks.push({ file: path.relative(R, full), term });
    }
  }
};
walk(chunksDir);

const b = await chromium.launch({ channel: 'chrome' });
const pl = await session(b);
const ad = await session(b);
for (const sess of [pl, ad]) {
  await sess.p.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (ev) => window.__cspViolations.push(ev.violatedDirective));
  });
}
await playerLogin(pl, 'player.alpha@lab.igaming.test');
await adminLogin(ad, 'superadmin@lab.igaming.test');

const cspRuntime = [];
const attachChecks = async (sess, base, routes) => {
  for (const pth of routes) {
    const pageErrors = [];
    const onE = (e) => pageErrors.push(String(e).slice(0, 120));
    sess.p.on('pageerror', onE);
    await sess.p.goto(base + pth, { waitUntil: 'networkidle' });
    const vCount = await sess.p.evaluate(() => (window.__cspViolations || []).length);
    sess.p.off('pageerror', onE);
    cspRuntime.push({ app: base === PL ? 'player' : 'backoffice', path: pth, cspViolations: vCount, pageErrors });
  }
};

await attachChecks(pl, PL, ['/', '/catalog', '/ajuda', '/login', '/account/support', '/account/preferences', '/account/privacy', '/account/notifications']);
await attachChecks(ad, BO, ['/login', '/backoffice', '/backoffice/content', '/backoffice/support', '/backoffice/reports']);

// 15 demos autorizadas
const demoResults = [];
for (const route of AUTHORIZED_DEMOS) {
  const pageErrors = [];
  const onE = (e) => pageErrors.push(String(e).slice(0, 120));
  pl.p.on('pageerror', onE);
  const resp = await pl.p.goto(PL + route + '?from=%2Fcatalog', { waitUntil: 'networkidle' });
  const info = await pl.p.evaluate(() => ({
    iframes: document.querySelectorAll('iframe').length,
    brokenImgs: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
    hasReturn: !!document.querySelector('a[href*="/catalog"]'),
  }));
  pl.p.off('pageerror', onE);
  demoResults.push({
    route,
    status: resp?.status() ?? 0,
    iframes: info.iframes,
    brokenImgs: info.brokenImgs,
    hasReturn: info.hasReturn,
    pageErrors,
    ok: (resp?.status() ?? 0) === 200 && info.iframes === 0 && info.brokenImgs === 0 && pageErrors.length === 0,
  });
}

// Componentes bloqueados
const blockedResults = [];
for (const route of BLOCKED_PAGES) {
  const resp = await pl.p.goto(PL + route, { waitUntil: 'networkidle' });
  const info = await pl.p.evaluate(() => ({
    iframes: document.querySelectorAll('iframe').length,
    playButtons: [...document.querySelectorAll('button')].filter((bt) => /jogar|apostar|girar|launch/i.test(bt.textContent || '')).length,
    unavailableNotice: /indispon[ií]vel|desativad|quarentena|licen[cç]a/i.test(document.body.innerText),
  }));
  blockedResults.push({ route, status: resp?.status() ?? 0, ...info, ok: (resp?.status() ?? 0) === 200 && info.iframes === 0 && info.playButtons === 0 && info.unavailableNotice });
}
for (const asset of ['/arcade/plinko/index.html', '/arcade/lines/index.html', '/arcade/parol-nights/index.html']) {
  const r = await fetch(PL + asset);
  blockedResults.push({ route: asset, status: r.status, ok: r.status === 404 });
}
const pgLaunch = await fetch(PL + '/api/pg/launch', { method: 'POST' });
blockedResults.push({ route: 'POST /api/pg/launch', status: pgLaunch.status, ok: pgLaunch.status === 410 });
const arcNoCsrf = await fetch(PL + '/api/play/arcade', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'crash_start', stakeMinor: 100 }) });
blockedResults.push({ route: 'POST /api/play/arcade (sem CSRF)', status: arcNoCsrf.status, ok: arcNoCsrf.status === 403 });
const arcCrash = await api(pl.p, '/api/play/arcade', { method: 'POST', body: JSON.stringify({ action: 'crash_start', stakeMinor: 100 }) }, 'cz_player_csrf');
blockedResults.push({ route: 'POST /api/play/arcade (crash_start)', status: arcCrash.s, ok: arcCrash.s === 410 });
const catHtml = await (await fetch(PL + '/catalog', { cache: 'no-store' })).text();
const catLeaks = ['PG Soft', 'PGSoft', 'Parol Nights', 'Arcade Crash'].filter((t) => catHtml.includes(t));
blockedResults.push({ route: 'SSR /catalog sem bloqueados', leaks: catLeaks, ok: catLeaks.length === 0 });

// Auditoria & PAM V2
const auditVerify = await api(ad.p, '/api/v1/admin/audit/verify');
const mfaUnenc = q("SELECT COUNT(*) n FROM users WHERE mfa_secret_enc IS NOT NULL AND mfa_secret_enc NOT LIKE 'enc:v1:%'")[0].n;
const grants = q('SELECT COUNT(*) n FROM role_permissions')[0].n;
const permsDistinct = q('SELECT COUNT(DISTINCT permission) n FROM role_permissions')[0].n;
const bootstrapRow = q("SELECT version FROM bootstrap_state WHERE key='security_baseline' LIMIT 1")[0];

await pl.ctx.close();
await ad.ctx.close();
await b.close();

const summary = {
  generatedAt: new Date().toISOString(),
  cspHeaderChecks,
  cspRuntime,
  ssrChecks,
  bundleLeaks,
  auditVerify: { status: auditVerify.s, valid: auditVerify.j?.valid === true, total: auditVerify.j?.total ?? null },
  pamV2: { mfaUnenc, grants, permsDistinct, baselineVersion: bootstrapRow?.version ?? null },
};

fs.writeFileSync(`${EVID}/csp-ssr-audit.json`, JSON.stringify(summary, null, 2));
fs.writeFileSync(`${EVID}/game-inventory-runtime.json`, JSON.stringify(demoResults, null, 2));
fs.writeFileSync(`${EVID}/blocked-routes.json`, JSON.stringify(blockedResults, null, 2));

const fails = [
  ...cspHeaderChecks.filter((c) => !c.hasNonce || !c.distinctNonces || !c.noUnsafeInlineInScriptSrc),
  ...cspRuntime.filter((c) => c.cspViolations > 0 || c.pageErrors.length > 0),
  ...ssrChecks.filter((c) => c.status !== 200 || !c.noBailout || !c.hasContent),
  ...bundleLeaks,
  ...demoResults.filter((d) => !d.ok),
  ...blockedResults.filter((d) => !d.ok),
  ...(auditVerify.j?.valid === true ? [] : ['audit']),
  ...(mfaUnenc === 0 && grants === 142 && permsDistinct === 39 && bootstrapRow?.version === 2 ? [] : ['pamV2']),
];
console.log('CSP/SSR/Bundle/Audit/PAM fails:', fails.length, 'Demos OK:', demoResults.filter((d) => d.ok).length + '/' + demoResults.length, 'Blocked OK:', blockedResults.filter((d) => d.ok).length + '/' + blockedResults.length);
if (fails.length) { console.log(JSON.stringify(fails, null, 2)); process.exit(1); }
