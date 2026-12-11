// Vídeo 07 — Dashboard analítico, relatórios, CSV e monitoramento real (HEALTHY/DEGRADED/UNAVAILABLE/UNKNOWN).
import fs from 'node:fs'; import net from 'node:net'; import { execFileSync, execSync } from 'node:child_process';
import { BO, EVID, S, adminLogin, api, chromium, q, recorder, session, sleep } from './common.mjs';
const { rec, save } = recorder('07-dashboard-reports');
const b = await chromium.launch({ channel: 'chrome' });
const s = await session(b, { video: true }); const { p } = s;
// A rota de monitoramento sonda ao vivo; a espera de 61 s só serve para a série histórica gravar a queda.
const redis = () => p.evaluate(async () => { const r = await fetch('/api/v1/admin/analytics/monitoring', { cache: 'no-store', signal: AbortSignal.timeout(15000) }); return r.json(); });
const statusOf = async (svc) => (await redis()).services?.find(x => x.service === svc)?.status;
const forceSample = async (wait = 3000) => { await sleep(wait); return statusOf('redis'); };
const portPid = (port) => Number(execSync(`fuser ${port}/tcp 2>/dev/null || true`).toString().trim().split(/\s+/)[0]);
try {
  await adminLogin(s, 'security@lab.igaming.test');
  await p.goto(BO + '/backoffice/reports', { waitUntil: 'networkidle' }); await s.caption('1. Analista de segurança: analytics agregado'); await sleep(2000);
  await s.shot('07-01-dashboard-analytics', true);
  const sum = await api(p, '/api/v1/admin/analytics/summary?range=today');
  rec('DASH-01', 'painel com dados reais da telemetria consentida', sum.s === 200 && sum.j?.meta?.dataOrigin === 'LOCAL_TELEMETRY' && sum.j?.meta?.kAnonymity === 5, `pageViews=${sum.j?.totals?.pageViews} k=${sum.j?.meta?.kAnonymity}`);
  rec('DASH-02', 'supressão k e secundária aplicadas nos buckets', (sum.j?.topPages ?? []).filter(x => x.suppressed).length !== 1 && (sum.j?.devices ?? []).filter(d => d.sessions === null).length !== 1, `suprimidos páginas=${(sum.j?.topPages ?? []).filter(x => x.suppressed).length}`);
  const tz = await api(p, '/api/v1/admin/analytics/summary?range=custom&from=2026-12-01&to=2026-12-10');
  rec('DASH-03', 'filtro de período personalizado com fuso America/Sao_Paulo', tz.s === 200 && tz.j?.meta?.timezone === 'America/Sao_Paulo', `HTTP ${tz.s}`);
  const bad = await api(p, '/api/v1/admin/analytics/summary?range=custom&from=2025-01-01&to=2026-12-10');
  rec('DASH-04', 'período fora da retenção/limite é recusado', bad.s === 400, `HTTP ${bad.s}`);
  await p.getByRole('button', { name: 'Últimos 7 dias' }).click(); await sleep(1500);
  await p.getByLabel('Relatório').selectOption('content-audit'); await sleep(1500);
  await s.caption('2. Relatório de auditoria de conteúdo'); await s.shot('07-02-relatorio-auditoria');
  const exp = await api(p, '/api/v1/admin/reports/export?report=access&range=today');
  rec('DASH-05', 'analista não exporta (admin:analytics:export só via SUPER_ADMIN)', exp.s === 403, `HTTP ${exp.s}`);

  // Monitoramento real: estados honestos
  await p.goto(BO + '/backoffice/reports', { waitUntil: 'networkidle' });
  const m0 = await redis();
  rec('MON-01', '7 serviços monitorados, sem endpoints expostos na resposta', m0.services?.length === 7 && !JSON.stringify(m0).match(/127\.0\.0\.1|localhost|https?:\/\/|[^"]\b:\d{4,5}\b/), m0.services?.map(x => `${x.service}=${x.status}`).join(' '));
  // UNKNOWN honesto: Financial Core congelado (SIGSTOP) → estado do PostgreSQL desconhecido, sem saúde fictícia
  const fc = portPid(18670); process.kill(fc, 'SIGSTOP');
  let pgS, fcS; try { pgS = await statusOf('postgresql'); fcS = await statusOf('financial_core'); } finally { process.kill(fc, 'SIGCONT'); }
  rec('MON-02', 'Financial Core sem resposta → PostgreSQL UNKNOWN e FC fora de HEALTHY', pgS === 'UNKNOWN' && fcS !== 'HEALTHY', `postgresql=${pgS} financial_core=${fcS}`);
  await s.caption('3. Derrubando o Redis local…');
  execSync('fuser -k -TERM 16670/tcp'); await sleep(1500);
  const down = await forceSample(61_000);
  rec('MON-03', 'Redis parado → UNAVAILABLE', down === 'UNAVAILABLE', `redis=${down}`);
  await p.reload({ waitUntil: 'networkidle' }); await sleep(1200); await s.shot('07-03-monitor-redis-indisponivel', true);
  await s.caption('4. Serviço respondendo errado → DEGRADED');
  const fake = net.createServer(c => { c.on('error', () => {}); c.on('data', () => c.end('+HELLO\r\n')); }); await new Promise((r, j) => { fake.once('error', j); fake.listen(16670, '127.0.0.1', r); });
  const deg = await forceSample(); await new Promise(r => { fake.close(r); setTimeout(r, 3000); });
  rec('MON-04', 'resposta inesperada → DEGRADED', deg === 'DEGRADED', `redis=${deg}`);
  await p.reload({ waitUntil: 'networkidle' }); await sleep(1200); await s.shot('07-04-monitor-degradado', true);
  execFileSync(`${S}/redis-up.sh`, { stdio: 'ignore' });
  const up = await forceSample();
  rec('MON-05', 'Redis de volta → HEALTHY', up === 'HEALTHY', `redis=${up}`);
  await s.caption('5. Recuperado: HEALTHY'); await p.reload({ waitUntil: 'networkidle' }); await sleep(1200); await s.shot('07-05-monitor-recuperado', true);
  const av = await api(p, '/api/v1/admin/analytics/summary?range=today');
  const redisAv = av.j?.availability?.find(x => x.service === 'redis');
  rec('MON-06', 'disponibilidade do dia reflete as quedas (não 100% fictício)', redisAv && redisAv.availabilityPct < 100, `redis=${redisAv?.availabilityPct}%`);

  // Exportação pelo SUPER_ADMIN + auditoria + CSV injection
  await adminLogin(s, 'superadmin@lab.igaming.test');
  await p.goto(BO + '/backoffice/reports', { waitUntil: 'networkidle' }); await sleep(1200);
  await p.getByLabel('Relatório').selectOption('content-audit'); await sleep(1200);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Exportar CSV' }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  rec('DASH-06', 'SUPER_ADMIN exporta CSV (MFA + permissão) e não há célula iniciando fórmula', csv.length > 0 && !csv.split(/\r?\n/).some(l => l.split(',').some(c => /^[=+\-@]/.test(c.replace(/^"/, '')))), `${csv.split('\n').length - 1} linhas`);
  const audit = q("SELECT COUNT(*) n FROM audit_logs WHERE action='REPORT_EXPORTED'")[0].n;
  rec('DASH-07', 'exportação auditada', audit > 0, `REPORT_EXPORTED=${audit}`);
  await s.caption('6. Exportação CSV auditada'); await s.shot('07-06-exportacao');
  fs.writeFileSync(`${EVID}/monitoring-states.json`, JSON.stringify({ unavailable: down, degraded: deg, healthy: up, redisAvailabilityPct: redisAv?.availabilityPct }, null, 2));
} catch (e) { try { const fc = portPid(18670); if (fc) process.kill(fc, 'SIGCONT'); } catch {} rec('DASH-ERR', 'fluxo dashboard/relatórios', false, String(e).slice(0, 300)); await s.shot('07-zz-erro', true).catch(() => {}); }
try { execFileSync(`${S}/redis-up.sh`, { stdio: 'ignore' }); } catch {}
await s.finish('07-dashboard-e-relatorios.webm'); await b.close();
const f = save(); console.log(f ? `${f} FALHAS` : 'OK'); process.exit(f ? 1 : 0);
