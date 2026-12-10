// Vídeo 01 — CMS completo: rascunho, upload, maker-checker, publicação, versão, diff, rollback, revogação, reinício, fallback.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { BO, EVID, PL, S, adminLogin as login, api as apiP, chromium, env, playerLogin, playerLogout, recorder, session, sleep, stack, waitUp } from './common.mjs';
import { DatabaseSync } from 'node:sqlite';
const sharp = createRequire(import.meta.url)('/home/curto-circuito/Documentos/DEV/Cassino-integration-03/apps/backoffice/node_modules/sharp');
const { results, rec, save } = recorder('01-cms');
const ART = `${S}/art`;
const runTag = crypto.randomBytes(2).toString('hex');
const ITEM_TITLE = `Banner de mesa clássica ${runTag}`;
const v2Art = `${ART}/banner-desktop-v2-${runTag}.png`;
await sharp(`${ART}/banner-desktop-v2.png`)
  .composite([{ input: { create: { width: 1, height: 1, channels: 4, background: { r: parseInt(runTag.slice(0, 2), 16), g: parseInt(runTag.slice(2, 4), 16), b: 120, alpha: 1 } } }, left: 0, top: 0 }])
  .png().toFile(v2Art);
const b = await chromium.launch({ channel: 'chrome' });
const sess = await session(b, { video: true }); const { ctx, p, shot, caption } = sess;
const adminLogin = (email) => login(sess, email);
const api = (path, init) => apiP(p, path, init);
const openItem = async (title) => { await p.goto(BO + '/backoffice/content', { waitUntil: 'networkidle' }); await p.getByRole('button', { name: title }).first().click(); await p.waitForTimeout(1200); };
const playerHome = () => fetch(PL + '/', { cache: 'no-store' }).then(r => r.text());
const HEAD1 = `Mesa clássica em destaque ${runTag}`;
const HEAD2 = HEAD1.replace('Mesa clássica', 'Roleta e dados');
let itemId = null;

try {
  // 1) Maker cria banner, envia imagens e salva rascunho
  await adminLogin('admin.one@lab.igaming.test');
  await p.goto(BO + '/backoffice/content', { waitUntil: 'networkidle' }); await caption('1. admin.one (autor) cria um banner');
  await p.getByLabel('Tipo do novo conteúdo').selectOption('banner'); await p.waitForTimeout(500);
  await p.getByLabel(/^Título \(interno\)/).fill(ITEM_TITLE);
  await p.getByLabel(/^Chamada curta/).fill('Mesa clássica');
  await p.getByLabel(/^Título do banner/).fill(HEAD1);
  await p.getByLabel('Texto', { exact: true }).fill('Roleta, dados e moeda com regras claras e créditos de demonstração.');
  await p.getByLabel(/^Texto alternativo/).fill('Arte abstrata em verde esmeralda com círculos dourados');
  await p.getByLabel(/^Rótulo do botão/).fill('Ver clássicos');
  await p.getByLabel(/^Link do botão/).fill('/catalog?cat=classicos');
  // upload inválido primeiro (desktop pequeno demais)
  await p.locator('input[type=file]').nth(0).setInputFiles(`${ART}/banner-small.png`); await p.waitForTimeout(1500);
  const rejected = await p.getByText(/dimens|largura|mínim|propor/i).first().isVisible().catch(() => false);
  rec('CMS-01', 'upload com resolução insuficiente é rejeitado no servidor', rejected, 'toast de rejeição exibido');
  await shot('01-01-upload-invalido-rejeitado');
  await p.locator('input[type=file]').nth(0).setInputFiles(`${ART}/banner-desktop-v1.png`); await p.waitForTimeout(2500);
  await p.locator('input[type=file]').nth(1).setInputFiles(`${ART}/banner-mobile-v1.png`); await p.waitForTimeout(2500);
  await caption('Preview desktop e mobile antes de salvar'); await shot('01-02-editor-preview-banner', true);
  rec('CMS-02', 'preview desktop/mobile renderiza imagens validadas', await p.locator('section[aria-label="Preview do banner"] img').count() === 2, '2 imagens no preview');
  await p.getByRole('button', { name: 'Salvar rascunho' }).click(); await p.waitForTimeout(1500);
  const list = await api('/api/v1/admin/content/items?type=banner');
  itemId = list.j?.items?.find(i => i.title === ITEM_TITLE)?.id;
  rec('CMS-03', 'rascunho persistido no PAM (API real)', !!itemId && list.j.items.find(i => i.id === itemId).status === 'DRAFT', `item=${itemId}`);
  await caption('2. Rascunho salvo — Player ainda não exibe'); await shot('01-03-rascunho-salvo');
  rec('CMS-04', 'rascunho NUNCA aparece no Player', !(await playerHome()).includes(HEAD1), 'HTML da home sem o título');
  await p.getByRole('button', { name: 'Enviar para revisão' }).click(); await p.waitForTimeout(1200);
  const selfApprove = await api(`/api/v1/admin/content/items/${itemId}/transition`, { method: 'POST', body: JSON.stringify({ action: 'approve' }) });
  rec('CMS-05', 'autor não aprova a própria versão (maker-checker no servidor)', selfApprove.s === 403, `status ${selfApprove.s} ${selfApprove.j?.error?.code}`);

  // 2) Checker aprova e publica
  await adminLogin('admin.two@lab.igaming.test'); await openItem(ITEM_TITLE);
  await caption('3. admin.two (revisor) aprova'); await shot('01-04-revisao-pendente');
  await p.getByRole('button', { name: 'Aprovar' }).click(); await p.waitForTimeout(1200);
  await caption('4. Publicação local'); await p.getByRole('button', { name: 'Publicar localmente' }).click(); await p.waitForTimeout(2000);
  await shot('01-05-publicado');
  let html = await playerHome();
  rec('CMS-06', 'publicação aparece no Player (revalidação por tag)', html.includes(HEAD1), 'título presente na home SSR');
  rec('CMS-07', 'imagem servida pelo proxy same-origin, sem URL do Backoffice', /\/api\/cms\/asset\/cma_[a-f0-9]{32}\?w=1280/.test(html) && !html.includes(':4123'), 'src=/api/cms/asset/…');

  // 3) Ver no Player
  await p.goto(PL + '/', { waitUntil: 'networkidle' }); await caption('5. Banner publicado no Player (:4122)'); await p.waitForTimeout(1500); await shot('01-06-player-banner-publicado');
  const imgOk = await p.evaluate(() => { const i = document.querySelector('img[src*="/api/cms/asset/"]'); return !!i && i.complete && i.naturalWidth > 0; });
  rec('CMS-08', 'imagem publicada carrega no navegador', imgOk, 'naturalWidth > 0');
  await p.setViewportSize({ width: 390, height: 844 }); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200); await shot('01-07-player-banner-mobile');
  const mob = await p.evaluate(() => document.querySelector('img[src*="/api/cms/asset/"]')?.currentSrc ?? ''); rec('CMS-09', 'mobile usa variante mobile (srcset)', /w=(390|768)/.test(mob), mob.replace(/^https?:\/\/[^/]+/, ''));
  await p.setViewportSize({ width: 1366, height: 820 });
  // Telemetria opcional exige conta autenticada com opt-in; geramos navegação, 404 e http_error em contexto isolado e restauramos opt-out.
  const pl = await session(b);
  try {
    await playerLogin(pl, 'player.alpha@lab.igaming.test');
    await pl.p.goto(PL + '/account/privacy', { waitUntil: 'networkidle' });
    const sw = pl.p.getByRole('switch', { name: /Telemetria opcional/ });
    if ((await sw.getAttribute('aria-checked')) !== 'true') { await sw.click(); await sleep(1200); }
    await pl.p.goto(PL + '/ajuda', { waitUntil: 'networkidle' }); await pl.p.goto(PL + '/catalog', { waitUntil: 'networkidle' });
    await pl.p.goto(PL + '/pagina-que-nao-existe', { waitUntil: 'networkidle' });
    await pl.p.evaluate(async () => { const r = await fetch('/api/pam/support/tickets/00000000-0000-0000-0000-000000000000'); await r.text(); });
    await sleep(800); await pl.p.evaluate(() => dispatchEvent(new Event('pagehide'))); await sleep(1500);
    await pl.p.goto(PL + '/account/privacy', { waitUntil: 'networkidle' });
    if ((await sw.getAttribute('aria-checked')) !== 'false') { await sw.click(); await sleep(1000); }
    await playerLogout(pl);
  } finally { await pl.finish(); }

  // 4) Nova versão (maker) → revisão → publicação (checker)
  await adminLogin('admin.one@lab.igaming.test'); await openItem(ITEM_TITLE);
  await caption('6. Alterar versão: novo título e nova arte');
  await p.getByLabel(/^Título do banner/).fill(HEAD2);
  await p.locator('input[type=file]').nth(0).setInputFiles(v2Art); await p.waitForTimeout(2500);
  await p.getByLabel(/^Justificativa da alteração/).fill('Atualização editorial do destaque de mesa');
  await p.getByRole('button', { name: 'Salvar rascunho' }).click(); await p.waitForTimeout(1500);
  rec('CMS-10', 'versão publicada segue no ar enquanto v2 é rascunho', (await playerHome()).includes(HEAD1), 'v1 continua na home');
  await p.getByRole('button', { name: 'Enviar para revisão' }).click(); await p.waitForTimeout(1000);
  await adminLogin('admin.two@lab.igaming.test'); await openItem(ITEM_TITLE);
  await p.getByRole('button', { name: 'Aprovar' }).click(); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: 'Publicar localmente' }).click(); await p.waitForTimeout(2000);
  html = await playerHome(); rec('CMS-11', 'v2 publicada substitui v1 no Player', html.includes(HEAD2) && !html.includes(HEAD1), 'home com o novo título');

  // 5) Histórico, diff e rollback
  await caption('7. Histórico de versões, diff e auditoria'); await p.getByRole('button', { name: 'Comparar com v1' }).click(); await p.waitForTimeout(1000);
  await p.locator('section[aria-label^="Diferenças"]').scrollIntoViewIfNeeded(); await shot('01-08-historico-diff-auditoria', true);
  const det = await api(`/api/v1/admin/content/items/${itemId}`);
  const acts = det.j?.history?.map(h => h.action) ?? [];
  rec('CMS-12', 'trilha auditada com identidade, ação e justificativa', ['CMS_CONTENT_CREATED', 'CMS_VERSION_APPROVED', 'CMS_VERSION_PUBLISHED', 'CMS_DRAFT_CREATED'].every(a => acts.includes(a)) && det.j.history.some(h => h.justification), `${acts.length} eventos`);
  rec('CMS-13', 'v1 arquivada (não apagada) após publicar v2', det.j?.item?.versions?.find(v => v.version === 1)?.status === 'ARCHIVED', 'v1=ARCHIVED');
  await adminLogin('admin.one@lab.igaming.test'); await openItem(ITEM_TITLE);
  await p.getByRole('button', { name: 'Restaurar v1' }).click();
  await p.getByRole('dialog').locator('textarea, input').first().fill('Rollback do destaque para a versão anterior');
  await p.getByRole('dialog').getByRole('button', { name: /Confirmar/ }).click(); await p.waitForTimeout(1500);
  const det2 = await api(`/api/v1/admin/content/items/${itemId}`);
  const v3 = det2.j?.item?.versions?.[0];
  rec('CMS-14', 'rollback cria nova versão auditável (v3 baseada na v1), sem apagar histórico', v3?.version === 3 && v3?.based_on_version === 1 && v3?.status === 'DRAFT' && det2.j.item.versions.length === 3, `v${v3?.version} ← v${v3?.based_on_version}`);
  rec('CMS-15', 'rollback ainda não publicado não altera o Player', (await playerHome()).includes(HEAD2), 'v2 no ar');
  await shot('01-09-rollback-v3-rascunho');

  // 6) Persistência após reinício do Backoffice
  await caption('8. Reinício do Backoffice'); stack('restart-backoffice'); await waitUp(BO + '/api/health');
  await adminLogin('admin.one@lab.igaming.test');
  const det3 = await api(`/api/v1/admin/content/items/${itemId}`);
  rec('CMS-16', 'conteúdo, versões e auditoria persistem após reinício', det3.j?.item?.versions?.length === 3 && det3.j.item.published_version === 2, `versões=${det3.j?.item?.versions?.length} publicada=v${det3.j?.item?.published_version}`);

  // 7) Sem permissão (support) — fail-closed no servidor
  await adminLogin('support@lab.igaming.test').catch(() => {});
  const sup = await api('/api/v1/admin/content/items');
  const supExp = await api('/api/v1/admin/reports/export?report=access&range=7d');
  rec('CMS-17', 'identidade sem permissão recebe 403 (CMS e exportação)', sup.s === 403 && supExp.s === 403, `items=${sup.s} export=${supExp.s}`);

  // 8) Analytics e relatório
  await adminLogin('superadmin@lab.igaming.test');
  await p.goto(BO + '/backoffice/reports', { waitUntil: 'networkidle' }); await caption('9. Analytics com dados persistidos'); await p.waitForTimeout(2500);
  await shot('01-10-analytics-dashboard', true);
  const sum = await api('/api/v1/admin/analytics/summary?range=today');
  rec('CMS-18', 'eventos do Player coletados, deduplicados e agregados', (sum.j?.totals?.pageViews ?? 0) > 0 && sum.j?.meta?.dataOrigin === 'LOCAL_TELEMETRY', `pageViews=${sum.j?.totals?.pageViews} sessões=${sum.j?.totals?.sessions}`);
  rec('CMS-19', 'erros de navegação/HTTP aparecem agregados', (sum.j?.errors ?? []).some(e => e.kind.startsWith('navigation')) && (sum.j?.errors ?? []).some(e => e.kind === 'http'), JSON.stringify(sum.j?.errors?.slice(0, 3)));
  const mon = await api('/api/v1/admin/analytics/monitoring');
  rec('CMS-20', 'monitoramento classifica os 7 serviços sem expor endpoints', mon.j?.services?.length === 7 && !JSON.stringify(mon.j).match(/127\.0\.0\.1|localhost|https?:\/\/|[^"]\b:\d{4,5}\b/), mon.j?.services?.map(s => `${s.service}=${s.status}`).join(' '));
  await p.getByRole('button', { name: 'Ontem' }).click(); await p.waitForTimeout(1500); await shot('01-11-analytics-filtro-ontem');
  await p.getByRole('button', { name: 'Últimos 7 dias' }).click(); await p.waitForTimeout(1500);
  await p.getByLabel('Relatório').selectOption('content-audit'); await p.waitForTimeout(1500);
  await caption('10. Relatório de auditoria de conteúdo + CSV'); await p.locator('text=Relatórios operacionais').scrollIntoViewIfNeeded(); await shot('01-12-relatorio-auditoria-conteudo');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Exportar CSV' }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8'); fs.writeFileSync(`${EVID}/export-content-audit.csv`, csv);
  rec('CMS-21', 'CSV exportado com autorização no servidor', csv.includes('CMS_VERSION_PUBLISHED'), `${csv.split('\n').length - 1} linhas`);
  const audit = new DatabaseSync(S + '/pam/pam.db', { readOnly: true }).prepare("SELECT COUNT(*) n FROM audit_logs WHERE action='REPORT_EXPORTED'").get().n;
  rec('CMS-22', 'exportação registrada na auditoria', audit > 0, `REPORT_EXPORTED=${audit}`);
  // Revogação por licença: desliga a imagem publicada na origem e tira o banner do Player sem imagem quebrada
  await adminLogin('admin.one@lab.igaming.test');
  const det4 = await api(`/api/v1/admin/content/items/${itemId}`);
  const pubVer = det4.j?.item?.versions?.find(v => v.version === det4.j.item.published_version);
  const assetId = pubVer?.payload?.desktopAssetId;
  const rv = await api(`/api/v1/admin/content/assets/${assetId}`, { method: 'POST', body: JSON.stringify({ reason: 'LICENSE', justification: 'Licença da arte desktop encerrada' }) });
  await sleep(1500); const h3 = await playerHome();
  const img3 = await fetch(`${PL}/api/cms/asset/${assetId}?w=1280`, { cache: 'no-store' });
  rec('CMS-27', 'revogação por licença: origem desliga a imagem e o banner sai do Player', rv.s === 200 && !h3.includes(HEAD2) && img3.status === 404, `revoke=${rv.s} imagem=${img3.status}`);
  await caption('11. Imagem revogada (licença): banner fora do Player'); await p.goto(PL + '/', { waitUntil: 'networkidle' }); await sleep(1200); await shot('01-13-player-apos-revogacao');
  const broken = await p.evaluate(() => [...document.images].filter(i => i.complete && i.naturalWidth === 0).length);
  rec('CMS-28', 'nenhuma imagem quebrada na home após revogação', broken === 0, `quebradas=${broken}`);
  await sleep(1500);
} catch (e) { rec('CMS-ERR', 'fluxo principal', false, String(e).slice(0, 300)); await shot('01-zz-erro', true).catch(() => {}); }

await sess.finish('01-cms-publicacao-completa.webm');

// 9) CMS indisponível → fallback seguro (Player segue 200 com conteúdo estático)
try {
  stack('restart-backoffice'); await waitUp(BO + '/api/health');
  const pidBo = fs.readFileSync(S + '/backoffice.pid', 'utf8').trim(); process.kill(Number(pidBo)); await waitUp(BO + '/api/health', false);
  const rv = await fetch(PL + '/api/internal/cms/revalidate', { method: 'POST', headers: { 'x-corezero-internal-client': 'backoffice-cms', 'x-corezero-internal-auth': env.PAM_INTERNAL_BFF_SECRET } });
  const r1 = await fetch(PL + '/'); const t1 = await r1.text();
  rec('CMS-23', 'CMS fora do ar: home 200 com fallback estático, sem erro', r1.status === 200 && t1.includes('Os guardiões chegaram ao catálogo') && !t1.includes(HEAD2), `status ${r1.status}, revalidate ${rv.status}`);
  const r2 = await fetch(PL + '/ajuda'); const t2 = await r2.text(); rec('CMS-24', 'CMS fora do ar: /ajuda usa FAQ estático', r2.status === 200 && t2.includes('modo demonstração'), `status ${r2.status}`);
  const bad = await fetch(PL + '/api/internal/cms/revalidate', { method: 'POST', headers: { 'x-corezero-internal-client': 'backoffice-cms', 'x-corezero-internal-auth': 'x'.repeat(64) } });
  rec('CMS-25', 'revalidação do Player recusa segredo inválido', bad.status === 401, `status ${bad.status}`);
  const ext = await fetch(PL + '/api/cms/asset/cma_' + '0'.repeat(32) + '?w=999'); rec('CMS-26', 'proxy de imagem recusa largura/ID fora do contrato', ext.status === 404, `status ${ext.status}`);
} catch (e) { rec('CMS-ERR2', 'fallback', false, String(e).slice(0, 300)); }
finally { fs.rmSync(v2Art, { force: true }); stack('restart-backoffice'); await waitUp(BO + '/api/health'); }

await b.close();
const f = save(); console.log(`\n${results.length - f}/${results.length} PASS`); process.exit(f ? 1 : 0);
