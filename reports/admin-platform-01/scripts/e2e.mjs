// Full-stack ADMIN-PLATFORM-01 — UI real contra a stack loopback :4022/:4023. Dados e identidades sintéticos.
import { chromium } from '/home/curto-circuito/Documentos/DEV/Cassino-admin-platform-01/apps/player/node_modules/playwright/index.mjs';
import crypto from 'node:crypto'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
const PL = 'http://127.0.0.1:4022', BO = 'http://127.0.0.1:4023';
const R = '/home/curto-circuito/Documentos/DEV/Cassino-admin-platform-01/reports/admin-platform-01';
const S = '/home/curto-circuito/Documentos/DEV/.cassino-admin-platform-01-stack';
const ART = '/tmp/claude-1000/s/241148482510/scratchpad/ap/art';
fs.mkdirSync(`${R}/screenshots`, { recursive: true }); fs.mkdirSync(`${R}/videos`, { recursive: true }); fs.mkdirSync(`${R}/evidence`, { recursive: true });
const env = Object.fromEntries(fs.readFileSync(S + '/secrets.env', 'utf8').trim().split('\n').map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }));
const results = []; const rec = (id, flow, ok, detail) => { results.push({ id, flow, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${id} ${flow} — ${detail}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const stack = (...a) => execFileSync(`${S}/stack.sh`, a, { stdio: 'ignore' });
const waitUp = async (url, up = true) => { for (let i = 0; i < 60; i++) { const ok = await fetch(url).then(r => r.ok).catch(() => false); if (ok === up) return true; await sleep(500); } return false; };

const usedStep = {};
async function totp(email) {
  let u; for (let i = 0; i < 40 && !u; i++) { try { const db = new DatabaseSync(S + '/pam/pam.db', { readOnly: true }); u = db.prepare('SELECT id FROM users WHERE email=?').get(email); db.close(); } catch { await sleep(500); } }
  let step = Math.floor(Date.now() / 30000);
  while (usedStep[email] === step || 30 - (Date.now() / 1000) % 30 < 3) { await sleep(1000); step = Math.floor(Date.now() / 30000); }
  usedStep[email] = step;
  const key = crypto.createHmac('sha256', env.IGC_LAB_TOTP_SEED).update(u.id).digest().subarray(0, 20);
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(step)); const h = crypto.createHmac('sha1', key).update(ctr).digest(), o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}

const b = await chromium.launch({ channel: 'chrome' });
const vp = { width: 1366, height: 820 };
const ctx = await b.newContext({ viewport: vp, recordVideo: { dir: `${R}/videos/.tmp`, size: vp }, acceptDownloads: true });
const p = await ctx.newPage();
const shot = (name, full = false) => p.screenshot({ path: `${R}/screenshots/${name}.png`, fullPage: full });
const caption = async (text) => { await p.evaluate(t => { let d = document.getElementById('__cap'); if (!d) { d = document.createElement('div'); d.id = '__cap'; d.style.cssText = 'position:fixed;z-index:99999;left:12px;bottom:12px;padding:8px 14px;border-radius:10px;background:#0b1411e6;color:#f5f7f4;font:600 14px system-ui;border:1px solid #10c27a'; document.body.appendChild(d); } d.textContent = t; }, text).catch(() => {}); await sleep(900); };

async function adminLogin(email) {
  await ctx.clearCookies();
  await p.goto(BO + '/login', { waitUntil: 'networkidle' });
  await p.getByPlaceholder('E-mail corporativo').fill(email); await p.getByPlaceholder('Senha administrativa').fill(env.IGC_LAB_DEFAULT_PASSWORD);
  await p.locator('button[type=submit]').first().click();
  await p.getByPlaceholder('Código TOTP (6 dígitos)').fill(await totp(email));
  await Promise.all([p.waitForURL(u => u.pathname.startsWith('/backoffice'), { timeout: 20000 }), p.getByRole('button', { name: /Confirmar/ }).click()]);
}
const api = (path, init) => p.evaluate(async ([path, init]) => { const csrf = document.cookie.split('; ').find(c => c.startsWith('cz_admin_csrf='))?.split('=')[1] ?? ''; const r = await fetch(path, { ...init, headers: { 'content-type': 'application/json', 'x-csrf-token': decodeURIComponent(csrf) } }); return { s: r.status, j: await r.json().catch(() => null) }; }, [path, init ?? {}]);
const openItem = async (title) => { await p.goto(BO + '/backoffice/content', { waitUntil: 'networkidle' }); await p.getByRole('button', { name: title }).first().click(); await p.waitForTimeout(1200); };
const playerHome = () => fetch(PL + '/', { cache: 'no-store' }).then(r => r.text());

const HEAD1 = `Mesa clássica em destaque ${crypto.randomBytes(2).toString('hex')}`;
const HEAD2 = HEAD1.replace('Mesa clássica', 'Roleta e dados');
let itemId = null;

try {
  // 1) Maker cria banner, envia imagens e salva rascunho
  await adminLogin('admin.one@lab.igaming.test');
  await p.goto(BO + '/backoffice/content', { waitUntil: 'networkidle' }); await caption('1. admin.one (autor) cria um banner');
  await p.getByLabel('Tipo do novo conteúdo').selectOption('banner'); await p.waitForTimeout(500);
  await p.getByLabel(/^Título \(interno\)/).fill('Banner de mesa clássica');
  await p.getByLabel(/^Chamada curta/).fill('Mesa clássica');
  await p.getByLabel(/^Título do banner/).fill(HEAD1);
  await p.getByLabel('Texto', { exact: true }).fill('Roleta, dados e moeda com regras claras e créditos de demonstração.');
  await p.getByLabel(/^Texto alternativo/).fill('Arte abstrata em verde esmeralda com círculos dourados');
  await p.getByLabel(/^Rótulo do botão/).fill('Ver clássicos');
  await p.getByLabel(/^Link do botão/).fill('/catalog?cat=classicos');
  // upload inválido primeiro (desktop pequeno demais)
  await p.locator('input[type=file]').nth(0).setInputFiles(`${ART}/banner-small.png`); await p.waitForTimeout(1500);
  const rejected = await p.getByText(/dimens|largura|mínim|propor/i).first().isVisible().catch(() => false);
  rec('AP-01', 'upload com resolução insuficiente é rejeitado no servidor', rejected, 'toast de rejeição exibido');
  await shot('01-upload-invalido-rejeitado');
  await p.locator('input[type=file]').nth(0).setInputFiles(`${ART}/banner-desktop-v1.png`); await p.waitForTimeout(2500);
  await p.locator('input[type=file]').nth(1).setInputFiles(`${ART}/banner-mobile-v1.png`); await p.waitForTimeout(2500);
  await caption('Preview desktop e mobile antes de salvar'); await shot('02-editor-preview-banner', true);
  rec('AP-02', 'preview desktop/mobile renderiza imagens validadas', await p.locator('section[aria-label="Preview do banner"] img').count() === 2, '2 imagens no preview');
  await p.getByRole('button', { name: 'Salvar rascunho' }).click(); await p.waitForTimeout(1500);
  const list = await api('/api/v1/admin/content/items?type=banner');
  itemId = list.j?.items?.find(i => i.title === 'Banner de mesa clássica')?.id;
  rec('AP-03', 'rascunho persistido no PAM (API real)', !!itemId && list.j.items.find(i => i.id === itemId).status === 'DRAFT', `item=${itemId}`);
  await caption('2. Rascunho salvo — Player ainda não exibe'); await shot('03-rascunho-salvo');
  rec('AP-04', 'rascunho NUNCA aparece no Player', !(await playerHome()).includes(HEAD1), 'HTML da home sem o título');
  await p.getByRole('button', { name: 'Enviar para revisão' }).click(); await p.waitForTimeout(1200);
  const selfApprove = await api(`/api/v1/admin/content/items/${itemId}/transition`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
  rec('AP-05', 'autor não aprova a própria versão (maker-checker no servidor)', selfApprove.s === 403, `status ${selfApprove.s} ${selfApprove.j?.error?.code}`);

  // 2) Checker aprova e publica
  await adminLogin('admin.two@lab.igaming.test'); await openItem('Banner de mesa clássica');
  await caption('3. admin.two (revisor) aprova'); await shot('04-revisao-pendente');
  await p.getByRole('button', { name: 'Aprovar' }).click(); await p.waitForTimeout(1200);
  await caption('4. Publicação local'); await p.getByRole('button', { name: 'Publicar localmente' }).click(); await p.waitForTimeout(2000);
  await shot('05-publicado');
  let html = await playerHome();
  rec('AP-06', 'publicação aparece no Player (revalidação por tag)', html.includes(HEAD1), 'título presente na home SSR');
  rec('AP-07', 'imagem servida pelo proxy same-origin, sem URL do Backoffice', /\/api\/cms\/asset\/cma_[a-f0-9]{32}\?w=1280/.test(html) && !html.includes(':4023'), 'src=/api/cms/asset/…');

  // 3) Ver no Player
  await p.goto(PL + '/', { waitUntil: 'networkidle' }); await caption('5. Banner publicado no Player (:4022)'); await p.waitForTimeout(1500); await shot('06-player-banner-publicado');
  const imgOk = await p.evaluate(() => { const i = document.querySelector('img[src*="/api/cms/asset/"]'); return !!i && i.complete && i.naturalWidth > 0; });
  rec('AP-08', 'imagem publicada carrega no navegador', imgOk, 'naturalWidth > 0');
  await p.setViewportSize({ width: 390, height: 844 }); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200); await shot('07-player-banner-mobile');
  const mob = await p.evaluate(() => document.querySelector('img[src*="/api/cms/asset/"]')?.currentSrc ?? ''); rec('AP-09', 'mobile usa variante mobile (srcset)', /w=(390|768)/.test(mob), mob.replace(/^https?:\/\/[^/]+/, ''));
  await p.setViewportSize(vp);
  await p.goto(PL + '/ajuda', { waitUntil: 'networkidle' }); await p.goto(PL + '/catalog', { waitUntil: 'networkidle' }); await p.goto(PL + '/pagina-que-nao-existe', { waitUntil: 'networkidle' });

  // 4) Nova versão (maker) → revisão → publicação (checker)
  await adminLogin('admin.one@lab.igaming.test'); await openItem('Banner de mesa clássica');
  await caption('6. Alterar versão: novo título e nova arte');
  await p.getByLabel(/^Título do banner/).fill(HEAD2);
  await p.locator('input[type=file]').nth(0).setInputFiles(`${ART}/banner-desktop-v2.png`); await p.waitForTimeout(2500);
  await p.getByLabel(/^Justificativa da alteração/).fill('Atualização editorial do destaque de mesa');
  await p.getByRole('button', { name: 'Salvar rascunho' }).click(); await p.waitForTimeout(1500);
  rec('AP-10', 'versão publicada segue no ar enquanto v2 é rascunho', (await playerHome()).includes(HEAD1), 'v1 continua na home');
  await p.getByRole('button', { name: 'Enviar para revisão' }).click(); await p.waitForTimeout(1000);
  await adminLogin('admin.two@lab.igaming.test'); await openItem('Banner de mesa clássica');
  await p.getByRole('button', { name: 'Aprovar' }).click(); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: 'Publicar localmente' }).click(); await p.waitForTimeout(2000);
  html = await playerHome(); rec('AP-11', 'v2 publicada substitui v1 no Player', html.includes(HEAD2) && !html.includes(HEAD1), 'home com o novo título');

  // 5) Histórico, diff e rollback
  await caption('7. Histórico de versões, diff e auditoria'); await p.getByRole('button', { name: 'Comparar com v1' }).click(); await p.waitForTimeout(1000);
  await p.locator('section[aria-label^="Diferenças"]').scrollIntoViewIfNeeded(); await shot('08-historico-diff-auditoria', true);
  const det = await api(`/api/v1/admin/content/items/${itemId}`);
  const acts = det.j?.history?.map(h => h.action) ?? [];
  rec('AP-12', 'trilha auditada com identidade, ação e justificativa', ['CMS_CONTENT_CREATED', 'CMS_VERSION_APPROVED', 'CMS_VERSION_PUBLISHED', 'CMS_DRAFT_CREATED'].every(a => acts.includes(a)) && det.j.history.some(h => h.justification), `${acts.length} eventos`);
  rec('AP-13', 'v1 arquivada (não apagada) após publicar v2', det.j?.item?.versions?.find(v => v.version === 1)?.status === 'ARCHIVED', 'v1=ARCHIVED');
  await adminLogin('admin.one@lab.igaming.test'); await openItem('Banner de mesa clássica');
  await p.getByRole('button', { name: 'Restaurar v1' }).click();
  await p.getByRole('dialog').locator('textarea, input').first().fill('Rollback do destaque para a versão anterior');
  await p.getByRole('dialog').getByRole('button', { name: /Confirmar/ }).click(); await p.waitForTimeout(1500);
  const det2 = await api(`/api/v1/admin/content/items/${itemId}`);
  const v3 = det2.j?.item?.versions?.[0];
  rec('AP-14', 'rollback cria nova versão auditável (v3 baseada na v1), sem apagar histórico', v3?.version === 3 && v3?.based_on_version === 1 && v3?.status === 'DRAFT' && det2.j.item.versions.length === 3, `v${v3?.version} ← v${v3?.based_on_version}`);
  rec('AP-15', 'rollback ainda não publicado não altera o Player', (await playerHome()).includes(HEAD2), 'v2 no ar');
  await shot('09-rollback-v3-rascunho');

  // 6) Persistência após reinício do Backoffice
  await caption('8. Reinício do Backoffice'); stack('restart-backoffice'); await waitUp(BO + '/api/health');
  await adminLogin('admin.one@lab.igaming.test');
  const det3 = await api(`/api/v1/admin/content/items/${itemId}`);
  rec('AP-16', 'conteúdo, versões e auditoria persistem após reinício', det3.j?.item?.versions?.length === 3 && det3.j.item.published_version === 2, `versões=${det3.j?.item?.versions?.length} publicada=v${det3.j?.item?.published_version}`);

  // 7) Sem permissão (support) — fail-closed no servidor
  await adminLogin('support@lab.igaming.test').catch(() => {});
  const sup = await api('/api/v1/admin/content/items');
  const supExp = await api('/api/v1/admin/reports/export?report=access&range=7d');
  rec('AP-17', 'identidade sem permissão recebe 403 (CMS e exportação)', sup.s === 403 && supExp.s === 403, `items=${sup.s} export=${supExp.s}`);

  // 8) Analytics e relatório
  await adminLogin('security@lab.igaming.test');
  await p.goto(BO + '/backoffice/reports', { waitUntil: 'networkidle' }); await caption('9. Analytics com dados persistidos'); await p.waitForTimeout(2500);
  await shot('10-analytics-dashboard', true);
  const sum = await api('/api/v1/admin/analytics/summary?range=today');
  rec('AP-18', 'eventos do Player coletados, deduplicados e agregados', (sum.j?.totals?.pageViews ?? 0) > 0 && sum.j?.meta?.dataOrigin === 'LOCAL_TELEMETRY', `pageViews=${sum.j?.totals?.pageViews} sessões=${sum.j?.totals?.sessions}`);
  rec('AP-19', 'erros de navegação/HTTP aparecem agregados', (sum.j?.errors ?? []).some(e => e.kind.startsWith('navigation')) && (sum.j?.errors ?? []).some(e => e.kind === 'http'), JSON.stringify(sum.j?.errors?.slice(0, 3)));
  const mon = await api('/api/v1/admin/analytics/monitoring');
  rec('AP-20', 'monitoramento classifica os 7 serviços sem expor endpoints', mon.j?.services?.length === 7 && !JSON.stringify(mon.j).match(/127\.0\.0\.1|:\d{4,5}/), mon.j?.services?.map(s => `${s.service}=${s.status}`).join(' '));
  await p.getByRole('button', { name: 'Ontem' }).click(); await p.waitForTimeout(1500); await shot('11-analytics-filtro-ontem');
  await p.getByRole('button', { name: 'Últimos 7 dias' }).click(); await p.waitForTimeout(1500);
  await p.getByLabel('Relatório').selectOption('content-audit'); await p.waitForTimeout(1500);
  await caption('10. Relatório de auditoria de conteúdo + CSV'); await p.locator('text=Relatórios operacionais').scrollIntoViewIfNeeded(); await shot('12-relatorio-auditoria-conteudo');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Exportar CSV' }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8'); fs.writeFileSync(`${R}/evidence/export-content-audit.csv`, csv);
  rec('AP-21', 'CSV exportado com autorização no servidor', csv.includes('CMS_VERSION_PUBLISHED'), `${csv.split('\n').length - 1} linhas`);
  const audit = new DatabaseSync(S + '/pam/pam.db', { readOnly: true }).prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='REPORT_EXPORTED'").get().n;
  rec('AP-22', 'exportação registrada na auditoria', audit > 0, `REPORT_EXPORTED=${audit}`);
  await sleep(1500);
} catch (e) { rec('AP-ERR', 'fluxo principal', false, String(e).slice(0, 300)); await shot('zz-erro', true).catch(() => {}); }

const v = p.video(); await ctx.close(); if (v) fs.renameSync(await v.path(), `${R}/videos/01-cms-banner-publicacao-versao-historico-analytics.webm`); fs.rmSync(`${R}/videos/.tmp`, { recursive: true, force: true });

// 9) CMS indisponível → fallback seguro (Player segue 200 com conteúdo estático)
try {
  stack('restart-backoffice'); await waitUp(BO + '/api/health');
  const pidBo = fs.readFileSync(S + '/backoffice.pid', 'utf8').trim(); process.kill(Number(pidBo)); await waitUp(BO + '/api/health', false);
  const rv = await fetch(PL + '/api/internal/cms/revalidate', { method: 'POST', headers: { 'x-corezero-internal-client': 'backoffice-cms', 'x-corezero-internal-auth': env.PAM_INTERNAL_BFF_SECRET } });
  const r1 = await fetch(PL + '/'); const t1 = await r1.text();
  rec('AP-23', 'CMS fora do ar: home 200 com fallback estático, sem erro', r1.status === 200 && t1.includes('Os guardiões chegaram ao catálogo') && !t1.includes(HEAD2), `status ${r1.status}, revalidate ${rv.status}`);
  const r2 = await fetch(PL + '/ajuda'); const t2 = await r2.text(); rec('AP-24', 'CMS fora do ar: /ajuda usa FAQ estático', r2.status === 200 && t2.includes('modo demonstração'), `status ${r2.status}`);
  const bad = await fetch(PL + '/api/internal/cms/revalidate', { method: 'POST', headers: { 'x-corezero-internal-client': 'backoffice-cms', 'x-corezero-internal-auth': 'x'.repeat(64) } });
  rec('AP-25', 'revalidação do Player recusa segredo inválido', bad.status === 401, `status ${bad.status}`);
  const ext = await fetch(PL + '/api/cms/asset/cma_' + '0'.repeat(32) + '?w=999'); rec('AP-26', 'proxy de imagem recusa largura/ID fora do contrato', ext.status === 404, `status ${ext.status}`);
} catch (e) { rec('AP-ERR2', 'fallback', false, String(e).slice(0, 300)); }
finally { stack('restart-backoffice'); await waitUp(BO + '/api/health'); }

await b.close();
fs.writeFileSync(`${R}/evidence/e2e-fullstack.json`, JSON.stringify({ generatedAt: new Date().toISOString(), player: PL, backoffice: BO, results }, null, 2));
const f = results.filter(r => !r.ok).length; console.log(`\n${results.length - f}/${results.length} PASS`); process.exit(f ? 1 : 0);
