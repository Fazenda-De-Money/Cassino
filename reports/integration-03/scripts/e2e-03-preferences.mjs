// Vídeo 03 — Preferências multissessão e isolamento entre contas no mesmo navegador (P0-8).
import { PL, S, api, chromium, playerLogin, playerLogout, q, recorder, session, sleep } from './common.mjs';
const { rec, save } = recorder('03-preferences');
const b = await chromium.launch({ channel: 'chrome' });
const d1 = await session(b, { video: true }); const { p } = d1;
const P = (path, init) => api(p, path, init, 'cz_player_csrf');
const theme = () => p.evaluate(() => document.documentElement.dataset.theme);
const prefs = async () => (await P('/api/pam/preferences')).j?.preferences;
try {
  await playerLogin(d1, 'player.alpha@lab.igaming.test');
  await p.goto(PL + '/account/preferences', { waitUntil: 'networkidle' }); await d1.caption('1. Conta alpha: tema claro, SFX desligado, favorito');
  await p.getByRole('button', { name: 'Claro Acessível' }).click(); await sleep(800);
  const sfx = p.getByRole('switch', { name: /Efeitos sonoros/ });
  if ((await sfx.getAttribute('aria-checked')) !== 'false') await sfx.click(); await sleep(800);
  await P('/api/pam/preferences', { method: 'PATCH', body: JSON.stringify({ favoriteIds: ['obsidian-bull'] }) }); await sleep(600);
  await p.goto(PL + '/account/profile', { waitUntil: 'networkidle' }); await d1.caption('2. Avatar da conta alpha');
  await p.getByLabel('Selecionar imagem para avatar').setInputFiles(`${S}/art/banner-mobile-v1.png`); await sleep(800);
  await p.getByRole('button', { name: /Salvar avatar/ }).click(); await sleep(1500); await d1.shot('03-01-alpha-perfil-avatar', true);
  const a1 = await prefs();
  rec('PREF-01', 'preferências da conta persistem no PAM', a1?.theme === 'light' && a1?.sfxEnabled === false && a1?.favoriteIds?.includes('obsidian-bull'), `theme=${a1?.theme} sfx=${a1?.sfxEnabled} fav=${a1?.favoriteIds}`);
  const alphaId = q("SELECT id FROM users WHERE email='player.alpha@lab.igaming.test'")[0].id;
  rec('PREF-02', 'avatar persistido (metadados no PAM, arquivo privado)', q('SELECT COUNT(*) n FROM player_avatars WHERE user_id=?', alphaId)[0].n === 1, 'player_avatars=1');
  const alphaNotif = q('SELECT id FROM player_notifications WHERE user_id=? LIMIT 1', alphaId)[0]?.id;
  const lo = await playerLogout(d1);
  rec('PREF-03', 'logout encerra a sessão', lo === 200 && (await P('/api/pam/preferences')).s === 401, `logout=${lo}`);

  // Mesma aba, outra conta
  await playerLogin(d1, 'player.beta@lab.igaming.test');
  await p.goto(PL + '/account/preferences', { waitUntil: 'networkidle' }); await sleep(1200); await d1.caption('3. Mesmo navegador, conta beta: nada da alpha');
  const bp = await prefs(); const bTheme = await theme();
  const ls = await p.evaluate(() => localStorage.getItem('eb_player_prefs_v1') ?? '');
  rec('ISO-01', 'beta não herda tema nem favoritos da alpha (servidor e UI); áudio é do dispositivo', bp?.theme !== 'light' && !bp?.favoriteIds?.includes('obsidian-bull') && bTheme !== 'light', `beta theme=${bp?.theme} ui=${bTheme} fav=${JSON.stringify(bp?.favoriteIds)}`);
  const bAvatar = await P('/api/pam/avatar');
  rec('ISO-02', 'beta não vê avatar da alpha', !bAvatar.j?.avatar?.hasAvatar && !JSON.stringify(bAvatar.j ?? {}).includes(alphaId), JSON.stringify(bAvatar.j).slice(0, 80));
  const bNotif = await P('/api/pam/notifications'); const notifIds = (bNotif.j?.notifications ?? bNotif.j?.items ?? []).map(n => n.id);
  rec('ISO-03', 'beta não lista notificações da alpha', !alphaNotif || !notifIds.includes(alphaNotif), `beta=${notifIds.length}`);
  const direct = alphaNotif ? (await P(`/api/pam/notifications/${alphaNotif}`, { method: 'PATCH', body: JSON.stringify({ status: 'READ' }) })).s : 404;
  const avatarByOwner = await p.evaluate(async (id) => (await fetch(`/api/pam/avatar?userId=${id}`)).status, alphaId);
  rec('ISO-04', 'acesso direto a recursos da alpha por ID é negado', [403, 404].includes(direct) && [403, 404].includes(avatarByOwner), `notif=${direct} avatar?userId=${avatarByOwner}`);
  rec('ISO-05', 'favoritos locais separados por identidade no navegador', !/"[^"]*beta[^"]*":\{[^}]*obsidian-bull/.test(ls), 'bucket por actor.id');
  await d1.shot('03-02-beta-sem-dados-alpha', true);
  await playerLogout(d1);

  // Volta para a alpha
  await playerLogin(d1, 'player.alpha@lab.igaming.test');
  await p.goto(PL + '/account/preferences', { waitUntil: 'networkidle' }); await sleep(1500); await d1.caption('4. De volta à alpha: tudo recuperado');
  const a2 = await prefs();
  rec('PREF-04', 'alpha recupera preferências e tema após troca de conta', a2?.theme === 'light' && a2?.favoriteIds?.includes('obsidian-bull') && (await theme()) === 'light', `ui=${await theme()}`);
  await d1.shot('03-03-alpha-recuperada', true);

  // Outro dispositivo (contexto limpo)
  const d2 = await session(b, { viewport: { width: 390, height: 844 } });
  await playerLogin(d2, 'player.alpha@lab.igaming.test');
  await d2.p.goto(PL + '/account/preferences', { waitUntil: 'networkidle' }); await sleep(1500);
  const d2p = (await api(d2.p, '/api/pam/preferences', {}, 'cz_player_csrf')).j?.preferences;
  rec('PREF-05', 'outro dispositivo recebe as preferências da conta', d2p?.theme === 'light' && d2p?.favoriteIds?.includes('obsidian-bull') && (await d2.p.evaluate(() => document.documentElement.dataset.theme)) === 'light', 'contexto novo, mobile');
  await d2.shot('03-04-segundo-dispositivo-mobile', true);
  await d2.ctx.clearCookies({ name: 'cz_player_access' }).catch(async () => { const c = (await d2.ctx.cookies()).filter(x => x.name !== 'cz_player_access'); await d2.ctx.clearCookies(); await d2.ctx.addCookies(c); });
  const exp = await d2.p.evaluate(async () => (await fetch('/api/pam/preferences')).status);
  rec('PREF-06', 'sessão expirada (sem access token) não lê preferências', [401, 403].includes(exp), `status ${exp}`);
  await d2.finish();
} catch (e) { rec('PREF-ERR', 'fluxo de preferências', false, String(e).slice(0, 300)); await d1.shot('03-zz-erro', true).catch(() => {}); }
await d1.finish('03-preferencias-multissessao.webm'); await b.close();
const f = save(); console.log(f ? `${f} FALHAS` : 'OK'); process.exit(f ? 1 : 0);
