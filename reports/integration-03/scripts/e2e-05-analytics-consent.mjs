// Vídeo 05 — Telemetria opcional só com consentimento válido, verificado no servidor; revogação descarta filas antigas.
import { DatabaseSync } from 'node:sqlite';
import { PL, S, api, chromium, playerLogin, playerLogout, recorder, session, sleep } from './common.mjs';
const { rec, save } = recorder('05-analytics-consent');
const events = () => { const d = new DatabaseSync(`${S}/pam/analytics.db`, { readOnly: true }); try { return d.prepare('SELECT COUNT(*) n FROM analytics_events').get().n; } finally { d.close(); } };
const b = await chromium.launch({ channel: 'chrome' });
const pl = await session(b, { video: true }); const { p } = pl;
const P = (path, init) => api(p, path, init, 'cz_player_csrf');
const flushes = []; p.on('response', r => { if (r.url().includes('/api/telemetry') && r.request().method() === 'POST') flushes.push({ status: r.status(), dropped: r.headers()['x-telemetry-dropped'] ?? null }); });
const browse = async () => { for (const path of ['/', '/catalog', '/ajuda']) { await p.goto(PL + path, { waitUntil: 'networkidle' }); await sleep(400); } await p.evaluate(() => dispatchEvent(new Event('pagehide'))); await sleep(1500); };
const consent = () => p.evaluate(async () => (await fetch('/api/telemetry', { cache: 'no-store' })).json());
const setOptIn = async (v) => { await p.goto(PL + '/account/privacy', { waitUntil: 'networkidle' }); const sw = p.getByRole('switch', { name: /Telemetria opcional/ }); if ((await sw.getAttribute('aria-checked')) !== String(v)) await sw.click(); await sleep(1500); };
try {
  // 0) Preparação: beta registra explicitamente "não" (o seed antigo pré-marcava o opt-in; corrigido no código)
  await playerLogin(pl, 'player.beta@lab.igaming.test'); await setOptIn(false); await playerLogout(pl);
  // 1) Anônimo
  await p.goto(PL + '/', { waitUntil: 'networkidle' }); await pl.caption('1. Visitante anônimo: telemetria desligada');
  const c0 = await consent(); let n0 = events(); await browse();
  rec('AN-01', 'anônimo: consentimento negado no servidor e nenhum evento gravado', c0.enabled === false && c0.reason === 'NO_SESSION' && events() === n0, `reason=${c0.reason} Δ=${events() - n0}`);
  // 2) Autenticado sem opt-in (padrão)
  await playerLogin(pl, 'player.alpha@lab.igaming.test'); await setOptIn(false);
  await pl.caption('2. Conta sem opt-in: nada é coletado'); await pl.shot('05-01-privacidade-desligada', true);
  const c1 = await consent(); n0 = events(); await browse();
  rec('AN-02', 'autenticado sem opt-in: NOT_GRANTED e zero eventos', c1.enabled === false && c1.reason === 'NOT_GRANTED' && events() === n0, `reason=${c1.reason} Δ=${events() - n0}`);
  // 3) Concede
  await setOptIn(true); await pl.caption('3. Titular concede: eventos passam a ser aceitos'); await pl.shot('05-02-privacidade-ligada', true);
  const c2 = await consent(); n0 = events(); await browse();
  const granted = events() - n0;
  rec('AN-03', 'com opt-in: epoch emitido e eventos aceitos pelo coletor', c2.enabled === true && /^[a-f0-9]{24}$/.test(c2.epoch) && granted > 0, `Δ=${granted}`);
  // 4) Revoga — lote antigo (epoch anterior) é descartado no servidor
  await setOptIn(false); await pl.caption('4. Revogação: fila antiga descartada');
  const stale = await p.evaluate(async (e) => { const r = await fetch(`/api/telemetry?e=${e}`, { method: 'POST', body: JSON.stringify({ events: [{ eventId: crypto.randomUUID(), sessionId: crypto.randomUUID(), type: 'page_view', route: '/', device: 'desktop' }] }) }); return { s: r.status, d: r.headers.get('x-telemetry-dropped') }; }, c2.epoch);
  n0 = events(); await browse();
  rec('AN-04', 'após revogar: lote com epoch antigo é descartado (204) e nada novo é gravado', stale.s === 204 && stale.d === 'NOT_GRANTED' && events() === n0, `stale=${stale.s}/${stale.d} Δ=${events() - n0}`);
  // 5) Reconcede → epoch novo; epoch antigo continua inválido
  await setOptIn(true); const c3 = await consent();
  const old = await p.evaluate(async (e) => { const r = await fetch(`/api/telemetry?e=${e}`, { method: 'POST', body: JSON.stringify({ events: [{ eventId: crypto.randomUUID(), sessionId: crypto.randomUUID(), type: 'page_view', route: '/', device: 'desktop' }] }) }); return r.headers.get('x-telemetry-dropped'); }, c2.epoch);
  rec('AN-05', 'reconcessão gera epoch novo; fila de antes da revogação segue descartada', c3.enabled && c3.epoch !== c2.epoch && old === 'STALE_EPOCH', `dropped=${old}`);
  // 6) Logout e troca de conta (beta sem opt-in)
  await playerLogout(pl); const c4 = await consent();
  await playerLogin(pl, 'player.beta@lab.igaming.test'); const c5 = await consent(); n0 = events(); await browse();
  rec('AN-06', 'logout desliga; outra conta sem opt-in não herda o consentimento', c4.enabled === false && c5.enabled === false && events() === n0, `logout=${c4.reason} beta=${c5.reason} Δ=${events() - n0}`);
  await pl.caption('5. Conta beta: sem consentimento, sem coleta'); await sleep(800);
  await playerLogout(pl);
  // 7) GPC e DNT, mesmo com opt-in salvo da alpha
  for (const [hdr, val, id] of [['Sec-GPC', '1', 'AN-07'], ['DNT', '1', 'AN-08']]) {
    const g = await session(b, { extra: { extraHTTPHeaders: { [hdr]: val } } });
    await playerLogin(g, 'player.alpha@lab.igaming.test');
    const cg = await g.p.evaluate(async () => (await fetch('/api/telemetry', { cache: 'no-store' })).json());
    const m0 = events(); for (const path of ['/', '/catalog']) await g.p.goto(PL + path, { waitUntil: 'networkidle' }); await g.p.evaluate(() => dispatchEvent(new Event('pagehide'))); await sleep(1500);
    rec(id, `${hdr}: telemetria desligada mesmo com opt-in salvo`, cg.enabled === false && cg.reason === 'PRIVACY_SIGNAL' && events() === m0, `reason=${cg.reason} Δ=${events() - m0}`);
    await g.finish();
  }
  // 8) Persistência do consentimento entre sessões/dispositivos (fonte = PAM)
  const d2 = await session(b); await playerLogin(d2, 'player.alpha@lab.igaming.test');
  const cd = await d2.p.evaluate(async () => (await fetch('/api/telemetry', { cache: 'no-store' })).json());
  rec('AN-09', 'consentimento vem do PAM: vale em outro dispositivo', cd.enabled === true, `enabled=${cd.enabled}`);
  await d2.finish();
  rec('AN-10', 'nenhum POST de telemetria aceito enquanto desligado', flushes.filter(f => f.status === 202).length >= 1 && flushes.filter(f => f.dropped).every(f => f.status === 204), JSON.stringify(flushes.slice(-6)));
  // deixa a alpha sem opt-in (estado padrão) ao final
  await playerLogin(pl, 'player.alpha@lab.igaming.test'); await setOptIn(false);
} catch (e) { rec('AN-ERR', 'fluxo de consentimento', false, String(e).slice(0, 300)); await pl.shot('05-zz-erro', true).catch(() => {}); }
await pl.finish('05-analytics-consentimento.webm'); await b.close();
const f = save(); console.log(f ? `${f} FALHAS` : 'OK'); process.exit(f ? 1 : 0);
