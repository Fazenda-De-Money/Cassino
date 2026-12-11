// Vídeo 02 — Suporte Player ↔ Backoffice: abertura, quarentena, nota interna, resposta, notificação, fechamento, reinício.
import { BO, PL, S, adminLogin, api, chromium, playerLogin, playerLogout, q, recorder, session, sleep, stack, waitUp } from './common.mjs';
const { rec, save } = recorder('02-support');
const b = await chromium.launch({ channel: 'chrome' });
const pl = await session(b, { video: true }); const { p } = pl;
const SUBJ = `Dúvida sobre sessão ${Math.random().toString(36).slice(2, 6)}`;
const NOTE = 'Triagem interna: correlacionar com alerta de sessão';
const REPLY = 'Olá! Verificamos sua sessão e está tudo regular. Pode seguir normalmente.';
let ticketId = null, attId = null;
try {
  await playerLogin(pl, 'player.alpha@lab.igaming.test');
  await p.goto(PL + '/account/support/new', { waitUntil: 'networkidle' }); await pl.caption('1. Jogador alpha abre um chamado (Player :4122)');
  await p.getByLabel('Categoria').selectOption('SECURITY');
  await p.getByLabel('Assunto').fill(SUBJ);
  await p.locator('#support-new-message').fill('Recebi um aviso de nova sessão e quero confirmar se foi um acesso meu.');
  await p.locator('input[type=file]').setInputFiles(`${S}/art/banner-small.png`);
  await pl.shot('02-01-player-novo-chamado');
  await Promise.all([p.waitForURL(u => /^\/account\/support\/(?!new$)[^/]+$/.test(u.pathname), { timeout: 20000 }), p.getByRole('button', { name: /Enviar chamado/ }).click()]);
  ticketId = p.url().split('/').pop();
  const t = q('SELECT status, user_id FROM support_tickets WHERE id=?', ticketId)[0];
  rec('SUP-01', 'chamado persistido no PAM com status OPEN', t?.status === 'OPEN', `ticket=${ticketId}`);
  const att = q('SELECT id, scan_status, quarantine_status FROM support_attachments WHERE ticket_id=?', ticketId)[0]; attId = att?.id;
  rec('SUP-02', 'anexo entra em quarentena sem antivírus local', att?.scan_status === 'UNSCANNED_NO_LOCAL_AV' && att?.quarantine_status === 'QUARANTINE_PENDING_SCAN', `${att?.scan_status}/${att?.quarantine_status}`);
  const dl = await p.evaluate(async (u) => (await fetch(u)).status, `/api/pam/support/tickets/${ticketId}/attachments/${attId}`);
  rec('SUP-03', 'titular não baixa anexo em quarentena (423)', dl === 423, `status ${dl}`);
  await pl.caption('2. Chamado aberto — anexo em quarentena'); await pl.shot('02-02-player-chamado-aberto', true);
  await playerLogout(pl);

  // Backoffice: atendente (SUPPORT) — lê, nota interna e responde; não atribui
  await adminLogin(pl, 'support@lab.igaming.test');
  await p.goto(BO + '/backoffice/support', { waitUntil: 'networkidle' }); await pl.caption('3. Atendente (SUPPORT) vê a fila no Backoffice :4123');
  await p.locator('tr', { hasText: SUBJ }).getByRole('button', { name: 'Atender' }).click(); await sleep(1500);
  await p.getByPlaceholder(/Registro interno de triagem/).fill(NOTE); await p.getByRole('button', { name: /Registrar nota/ }).click(); await sleep(1200);
  await p.getByPlaceholder(/Escreva a resposta operacional/).fill(REPLY); await p.getByRole('button', { name: /Enviar resposta/ }).click(); await sleep(1500);
  await pl.caption('4. Nota interna + resposta pública registradas'); await pl.shot('02-03-backoffice-nota-e-resposta', true);
  const msgs = q('SELECT is_internal, body FROM support_messages WHERE ticket_id=? ORDER BY created_at', ticketId);
  rec('SUP-04', 'nota interna e resposta pública gravadas separadamente', msgs.some(m => m.is_internal === 1 && m.body === NOTE) && msgs.some(m => m.is_internal === 0 && m.body === REPLY), `${msgs.length} mensagens`);
  const opId = q("SELECT id FROM users WHERE email='support@lab.igaming.test'")[0].id;
  const assignDenied = await api(p, `/api/v1/admin/support/tickets/${ticketId}`, { method: 'PATCH', body: JSON.stringify({ assignedTo: opId, note: 'Atribuição pelo próprio atendente' }) });
  rec('SUP-05', 'atendente sem admin:support:assign não atribui (403)', assignDenied.s === 403, `status ${assignDenied.s} ${assignDenied.j?.error?.code ?? ''}`);
  const boDl = await p.evaluate(async (u) => (await fetch(u)).status, `/api/v1/admin/support/tickets/${ticketId}/attachments/${attId}`);
  rec('SUP-06', 'operação também não baixa anexo em quarentena (423)', boDl === 423, `status ${boDl}`);

  // Supervisor (ADMIN): atribui e muda status
  await adminLogin(pl, 'admin.one@lab.igaming.test');
  const asg = await api(p, `/api/v1/admin/support/tickets/${ticketId}`, { method: 'PATCH', body: JSON.stringify({ assignedTo: opId, status: 'IN_PROGRESS', note: 'Atribuição ao atendente de plantão' }) });
  rec('SUP-07', 'supervisor (ADMIN) atribui e altera status', asg.s === 200, `status ${asg.s} ${asg.j?.error?.code ?? ''}`);
  const fin = await (async () => { await adminLogin(pl, 'finance@lab.igaming.test'); return api(p, '/api/v1/admin/support/tickets'); })();
  rec('SUP-08', 'identidade sem admin:support:read recebe 403 na fila', fin.s === 403, `status ${fin.s}`);

  // Player: notificação e resposta visível; nota interna nunca
  await p.context().clearCookies();
  await playerLogin(pl, 'player.alpha@lab.igaming.test');
  await p.goto(PL + '/account/notifications', { waitUntil: 'networkidle' }); await pl.caption('5. Jogador recebe notificação da resposta'); await sleep(1200); await pl.shot('02-04-player-notificacao');
  const notif = q("SELECT COUNT(*) n FROM player_notifications WHERE related_ticket_id=? AND type='SUPPORT_REPLY'", ticketId)[0].n;
  rec('SUP-09', 'resposta gera notificação persistente ao titular', notif >= 1, `notificações=${notif}`);
  await p.goto(PL + `/account/support/${ticketId}`, { waitUntil: 'networkidle' }); await sleep(1200);
  const html = await p.content(); const apiView = await p.evaluate(async (u) => (await fetch(u)).text(), `/api/pam/support/tickets/${ticketId}`);
  rec('SUP-10', 'Player vê a resposta pública', html.includes(REPLY.slice(0, 30)), 'texto presente');
  rec('SUP-11', 'nota interna nunca chega ao Player (HTML e API)', !html.includes(NOTE) && !apiView.includes(NOTE) && !apiView.includes('is_internal":1'), 'ausente');
  await pl.caption('6. Resposta visível; nota interna oculta'); await pl.shot('02-05-player-resposta', true);
  await playerLogout(pl);

  // Isolamento: beta não vê o chamado de alpha
  await playerLogin(pl, 'player.beta@lab.igaming.test');
  const cross = await p.evaluate(async (u) => (await fetch(u)).status, `/api/pam/support/tickets/${ticketId}`);
  const crossAtt = await p.evaluate(async (u) => (await fetch(u)).status, `/api/pam/support/tickets/${ticketId}/attachments/${attId}`);
  await p.goto(PL + '/account/support', { waitUntil: 'networkidle' });
  rec('SUP-12', 'outro jogador não acessa chamado nem anexo por ID direto (404)', cross === 404 && crossAtt === 404 && !(await p.content()).includes(SUBJ), `ticket=${cross} anexo=${crossAtt}`);
  await playerLogout(pl);

  // Fechamento (COMPLIANCE tem admin:support:close) e persistência após reinício
  await adminLogin(pl, 'compliance@lab.igaming.test');
  const close = await api(p, `/api/v1/admin/support/tickets/${ticketId}`, { method: 'PATCH', body: JSON.stringify({ status: 'CLOSED', note: 'Atendimento concluído e confirmado' }) });
  rec('SUP-13', 'fechamento com admin:support:close', close.s === 200, `status ${close.s} ${close.j?.error?.code ?? ''}`);
  await pl.caption('7. Reinício do Backoffice'); stack('restart-backoffice'); await waitUp(BO + '/api/health');
  await p.context().clearCookies(); await playerLogin(pl, 'player.alpha@lab.igaming.test');
  await p.goto(PL + `/account/support/${ticketId}`, { waitUntil: 'networkidle' }); await sleep(1200);
  const after = await p.evaluate(async (u) => (await fetch(u)).json(), `/api/pam/support/tickets/${ticketId}`);
  const st = after?.ticket?.status ?? after?.ticket?.ticket?.status;
  rec('SUP-14', 'chamado, mensagens e status persistem após reinício', st === 'CLOSED' && JSON.stringify(after).includes(REPLY.slice(0, 20)), `status=${st}`);
  await pl.caption('8. Após reinício: fechado, histórico preservado'); await pl.shot('02-06-player-fechado-apos-reinicio', true);
} catch (e) { rec('SUP-ERR', 'fluxo de suporte', false, String(e).slice(0, 300)); await pl.shot('02-zz-erro', true).catch(() => {}); }
await pl.finish('02-suporte-player-backoffice.webm'); await b.close();
const f = save(); console.log(f ? `${f} FALHAS` : 'OK'); process.exit(f ? 1 : 0);
