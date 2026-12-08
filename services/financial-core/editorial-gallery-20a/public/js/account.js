import { icon } from "./icons.js";
import { api, esc, state } from "./state.js";

const SECTIONS = [
  { id: "profile", title: "Dados pessoais", desc: "Perfil sintético e idioma" },
  { id: "security", title: "Segurança", desc: "Senha, MFA e sessões" },
  { id: "history", title: "Histórico", desc: "Atividades e acessos" },
  { id: "preferences", title: "Preferências", desc: "Idioma, áudio e movimento" },
  { id: "privacy", title: "Privacidade", desc: "Dados e notificações" },
  { id: "responsible-use", title: "Uso responsável", desc: "Pausas e limites de tempo" },
  { id: "support", title: "Suporte", desc: "Ajuda e contato" },
  { id: "notifications", title: "Notificações", desc: "Avisos reais de homologação" },
];

export function renderAccountPage(subSection = "profile") {
  const acc = state.account;
  if (!acc?.loggedIn) {
    return `
      <section class="panel" aria-labelledby="login-title">
        <h1 id="login-title" class="section-title">Sessão encerrada</h1>
        <p class="hero-sub">Ambiente privado de homologação. Entre novamente usando uma identidade sintética autorizada.</p>
        <div><button class="btn btn-primary" type="button" data-action="login-synthetic">Entrar com conta sintética</button></div>
        <p class="live-status" aria-live="polite">${esc(state.statusMsg)}</p>
      </section>`;
  }

  return `
    <section aria-labelledby="account-heading">
      <div class="section-head">
        <div>
          <h1 id="account-heading" class="section-title">Minha conta</h1>
          <p class="hero-sub">Gerencie seu perfil sintético e suas preferências.</p>
        </div>
        <span class="notice-pill">Homologação • sem dinheiro real</span>
      </div>
      <div class="account-shell">
        <nav class="account-list" aria-label="Seções da conta">
          ${SECTIONS.map((s) => `
            <a class="account-item" href="/account/${s.id === "profile" ? "profile" : s.id}" data-nav aria-current="${subSection === s.id ? "true" : "false"}">
              <span><strong>${esc(s.title)}</strong><small>${esc(s.desc)}</small></span>
              ${icon("chevronRight", 18)}
            </a>`).join("")}
          <button class="account-item" type="button" data-action="logout">
            <span><strong>Sair</strong><small>Encerrar sessão sintética atual</small></span>
            ${icon("chevronRight", 18)}
          </button>
        </nav>
        <div class="panel">
          ${renderAccountDetail(subSection, acc)}
          <p class="live-status" aria-live="polite">${esc(state.statusMsg)}</p>
        </div>
      </div>
    </section>`;
}

function renderAccountDetail(sec, acc) {
  if (sec === "profile") {
    return `
      <h2 class="section-title">Dados pessoais</h2>
      <form data-action="save-profile" class="panel" style="padding:0;border:0">
        <label for="profile-name">Nome de exibição (sintético)</label>
        <input id="profile-name" class="input-field" name="displayName" required minlength="3" maxlength="48" value="${esc(acc.profile.displayName)}" />
        <label for="profile-handle">Identificador privado</label>
        <input id="profile-handle" class="input-field" value="${esc(acc.profile.handle)}" disabled />
        <div><button class="btn btn-primary" type="submit">Salvar perfil</button></div>
      </form>`;
  }
  if (sec === "security") {
    return `
      <h2 class="section-title">Segurança</h2>
      <p><strong>MFA:</strong> ${esc(acc.security.mfaStatus)} · <strong>Última verificação:</strong> ${esc(acc.security.lastVerifiedAt.slice(0, 16).replace("T", " "))}</p>
      <p class="hero-sub">Cookies host-only, HttpOnly e CSRF preservados no PAM. Nenhuma senha ou segredo é exposto ao navegador.</p>
      <div class="account-list">
        ${acc.security.sessions.map((s) => `
          <div class="panel" style="padding:12px">
            <div class="section-head">
              <div><strong>${esc(s.label)}</strong><div class="hero-sub">${esc(s.location)} · ${esc(s.activeAt)}</div></div>
              ${s.current ? `<span class="notice-pill">Atual</span>` : `<button class="btn" type="button" data-action="revoke-session" data-session-id="${esc(s.id)}">Revogar</button>`}
            </div>
          </div>`).join("")}
      </div>`;
  }
  if (sec === "history") {
    return `
      <h2 class="section-title">Histórico</h2>
      <p class="hero-sub">Registros de acesso e demonstração autorizados (sem transações reais).</p>
      <div class="account-list">
        ${acc.history.map((h) => `<div class="panel" style="padding:12px"><strong>${esc(h.title)}</strong><div class="hero-sub">${esc(h.detail)} · ${esc(h.at)}</div></div>`).join("")}
      </div>`;
  }
  if (sec === "preferences") {
    return `
      <h2 class="section-title">Preferências</h2>
      <label class="account-item"><input type="checkbox" data-action="pref-toggle" data-field="audioEnabled" ${acc.preferences.audioEnabled ? "checked" : ""} /><span><strong>Áudio nas demonstrações</strong><small>Ativado somente mediante ação explícita</small></span></label>
      <label class="account-item"><input type="checkbox" data-action="pref-toggle" data-field="reducedMotion" ${acc.preferences.reducedMotion ? "checked" : ""} /><span><strong>Movimento reduzido</strong><small>Remove transições e animações contínuas</small></span></label>`;
  }
  if (sec === "privacy") {
    return `
      <h2 class="section-title">Privacidade</h2>
      <label class="account-item"><input type="checkbox" data-action="priv-toggle" data-field="securityAlerts" ${acc.privacy.securityAlerts ? "checked" : ""} /><span><strong>Alertas de segurança</strong><small>Notificar novos acessos e revogações</small></span></label>
      <label class="account-item"><input type="checkbox" data-action="priv-toggle" data-field="auditDigest" ${acc.privacy.auditDigest ? "checked" : ""} /><span><strong>Resumo de auditoria</strong><small>Avisos de catálogo e correspondência artística</small></span></label>`;
  }
  if (sec === "responsible-use") {
    return `
      <h2 class="section-title">Uso responsável</h2>
      <form data-action="save-responsible" class="panel" style="padding:0;border:0">
        <label class="account-item"><input type="checkbox" name="breakEnabled" ${acc.responsibleUse.breakEnabled ? "checked" : ""} /><span><strong>Lembrete de pausa ativo</strong><small>Aviso visual discreto durante sessões de estudo</small></span></label>
        <label for="rem-min">Intervalo de lembrete (minutos)</label>
        <select id="rem-min" class="select-field" name="sessionReminderMinutes">
          ${[15, 30, 45, 60].map((m) => `<option value="${m}" ${acc.responsibleUse.sessionReminderMinutes === m ? "selected" : ""}>${m} min</option>`).join("")}
        </select>
        <div><button class="btn btn-primary" type="submit">Salvar configuração</button></div>
      </form>`;
  }
  if (sec === "notifications") {
    return `
      <div class="section-head"><h2 class="section-title">Notificações</h2><button class="btn" type="button" data-action="read-all-notifs">Marcar todas como lidas</button></div>
      <div class="account-list">
        ${acc.notifications.map((n) => `
          <div class="panel" style="padding:12px">
            <div class="section-head">
              <div><strong>${esc(n.title)}</strong>${!n.read ? ' <span class="badge-dot">Nova</span>' : ""}<div class="hero-sub">${esc(n.detail)}</div></div>
              ${!n.read ? `<button class="btn" type="button" data-action="read-notif" data-notif-id="${esc(n.id)}">Lida</button>` : ""}
            </div>
          </div>`).join("")}
      </div>`;
  }
  return `
    <h2 class="section-title">Suporte e Revisão Técnica</h2>
    <p>Ambiente restrito à homologação da marca Esmeralda Bet sobre créditos sintéticos sem valor monetário.</p>
    <p><a class="btn" href="/art-audit" data-nav>Abrir Auditoria Artística (20A)</a></p>`;
}

export async function handleAccountSubmit(form) {
  const action = form.dataset.action;
  if (action === "save-profile") {
    const fd = new FormData(form);
    const res = await api("/api/account/profile", { method: "PATCH", body: JSON.stringify({ displayName: fd.get("displayName") }) });
    state.account.profile = res.profile;
    state.statusMsg = "Perfil sintético salvo.";
  } else if (action === "save-responsible") {
    const fd = new FormData(form);
    const res = await api("/api/account/responsible-use", {
      method: "PATCH",
      body: JSON.stringify({ breakEnabled: fd.get("breakEnabled") === "on", sessionReminderMinutes: Number(fd.get("sessionReminderMinutes")) }),
    });
    state.account.responsibleUse = res.responsibleUse;
    state.statusMsg = "Configuração de pausa salva.";
  }
}
