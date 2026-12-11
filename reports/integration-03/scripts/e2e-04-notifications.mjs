// Vídeo 04 — Notificações persistentes: geração, preferência respeitada, leitura entre sessões, reinício, isolamento.
import { BO, PL, adminLogin, api, chromium, playerLogin, playerLogout, q, recorder, session, sleep, stack, waitUp } from './common.mjs';
const { rec, save } = recorder('04-notifications');
const b = await chromium.launch({ channel: 'chrome' });
const pl = await session(b, { video: true }); const { p } = pl;
const P = (path, init) => api(p, path, init, 'cz_player_csrf');
const alphaId = q("SELECT id FROM users WHERE email='player.alpha@lab.igaming.test'")[0].id;
const count = (type) => q('SELECT COUNT(*) n FROM player_notifications WHERE user_id=? AND type=?', alphaId, type)[0].n;
const reply = async (ticketId, text) => { await adminLogin(pl, 'support@lab.igaming.test'); return api(p, `/api/v1/admin/support/tickets/${ticketId}/messages`, { method: 'POST', body: JSON.stringify({ body: text, isInternal: false }) }); };
try {
  await playerLogin(pl, 'player.alpha@lab.igaming.test');
  const t = await P('/api/pam/support/tickets', { method: 'POST', body: JSON.stringify({ category: 'MY_ACCOUNT', priority: 'LOW', subject: 'Notificações de teste', message: 'Chamado sintético para validar notificações persistentes.' }) });
  const ticketId = t.j?.ticket?.ticket?.id;
  rec('NOT-00', 'chamado sintético criado pelo titular', !!ticketId, `status ${t.s}`);
  // Preferência desligada → resposta não notifica
  await P('/api/pam/preferences', { method: 'PATCH', body: JSON.stringify({ notifySupportReply: false }) });
  const before = count('SUPPORT_REPLY');
  await reply(ticketId, 'Resposta enquanto as notificações de suporte estão desligadas.');
  rec('NOT-01', 'preferência notifySupportReply=false é respeitada no servidor', count('SUPPORT_REPLY') === before, `antes=${before} depois=${count('SUPPORT_REPLY')}`);
  await p.context().clearCookies(); await playerLogin(pl, 'player.alpha@lab.igaming.test');
  await P('/api/pam/preferences', { method: 'PATCH', body: JSON.stringify({ notifySupportReply: true }) });
  await reply(ticketId, 'Resposta com notificações de suporte ligadas.');
  rec('NOT-02', 'com a preferência ligada, a resposta notifica', count('SUPPORT_REPLY') === before + 1, `total=${count('SUPPORT_REPLY')}`);

  await p.context().clearCookies(); await playerLogin(pl, 'player.alpha@lab.igaming.test');
  await p.goto(PL + '/', { waitUntil: 'networkidle' }); await sleep(1200); await pl.caption('1. Badge de não lidas no Player');
  const unread1 = (await P('/api/pam/notifications?status=UNREAD')).j;
  await pl.shot('04-01-badge-nao-lidas');
  await p.goto(PL + '/account/notifications', { waitUntil: 'networkidle' }); await sleep(1000); await pl.caption('2. Central de notificações');
  await pl.shot('04-02-central-notificacoes', true);
  await p.getByRole('button', { name: 'Marcar lida' }).first().click(); await sleep(1200);
  const readNow = q("SELECT COUNT(*) n FROM player_notifications WHERE user_id=? AND status='READ'", alphaId)[0].n;
  rec('NOT-03', 'marcar como lida persiste no PAM', readNow >= 1, `READ=${readNow}`);
  await p.reload({ waitUntil: 'networkidle' }); await sleep(800);
  const other = await session(b); await playerLogin(other, 'player.alpha@lab.igaming.test');
  const o = await api(other.p, '/api/pam/notifications', {}, 'cz_player_csrf');
  const oItems = o.j?.notifications ?? o.j?.items ?? [];
  rec('NOT-04', 'estado de leitura igual em outra sessão/dispositivo', oItems.filter(n => n.status === 'READ').length === readNow, `outra sessão READ=${oItems.filter(n => n.status === 'READ').length}`);
  await other.finish();
  await p.getByRole('button', { name: 'Arquivar' }).first().click(); await sleep(1000);
  const snap = JSON.stringify(q('SELECT status, COUNT(*) n FROM player_notifications WHERE user_id=? GROUP BY status ORDER BY status', alphaId));
  await pl.caption('3. Reinício do Backoffice'); stack('restart-backoffice'); await waitUp(BO + '/api/health');
  await p.reload({ waitUntil: 'networkidle' }); await sleep(1200);
  const after = JSON.stringify(q('SELECT status, COUNT(*) n FROM player_notifications WHERE user_id=? GROUP BY status ORDER BY status', alphaId));
  rec('NOT-05', 'notificações e estados (lida/arquivada) idênticos após reinício', after === snap && after.includes('ARCHIVED'), after);
  await pl.caption('4. Após reinício: lidas e arquivadas preservadas'); await pl.shot('04-03-apos-reinicio', true);
  const html = await p.content();
  rec('NOT-06', 'conteúdo da notificação não carrega nota interna', !q("SELECT body FROM support_messages WHERE is_internal=1").some(m => html.includes(m.body)), 'sem notas internas no HTML');
  await playerLogout(pl);
  await playerLogin(pl, 'player.beta@lab.igaming.test');
  const bl = await P('/api/pam/notifications'); const bItems = bl.j?.notifications ?? bl.j?.items ?? [];
  rec('NOT-07', 'beta não recebe nem lista notificações da alpha', bItems.every(n => !q('SELECT 1 FROM player_notifications WHERE id=? AND user_id=?', n.id, alphaId).length), `beta=${bItems.length}`);
  await p.goto(PL + '/account/notifications', { waitUntil: 'networkidle' }); await pl.caption('5. Conta beta: sem notificações da alpha'); await sleep(1000); await pl.shot('04-04-beta-isolada', true);
  rec('NOT-08', 'contador de não lidas vem do servidor', typeof (unread1?.unreadCount ?? unread1?.counters?.UNREAD) === 'number', JSON.stringify(unread1 ?? {}).slice(0, 80));
} catch (e) { rec('NOT-ERR', 'fluxo de notificações', false, String(e).slice(0, 300)); await pl.shot('04-zz-erro', true).catch(() => {}); }
await pl.finish('04-notificacoes-persistentes.webm'); await b.close();
const f = save(); console.log(f ? `${f} FALHAS` : 'OK'); process.exit(f ? 1 : 0);
