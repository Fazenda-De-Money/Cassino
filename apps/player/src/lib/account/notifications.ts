export type NotificationCategory = "security" | "account" | "system" | "support";

export interface ProductNotification {
  readonly id: string;
  readonly category: NotificationCategory;
  readonly categoryLabel: string;
  readonly title: string;
  readonly summary: string;
  readonly detail: string;
  readonly createdAt: string;
  readonly actionHref?: string;
  readonly actionLabel?: string;
}

export interface ActivityEventLike {
  readonly id: string;
  readonly created_at: string;
  readonly action: string;
  readonly resource_type: string;
  readonly outcome: string;
}

const SECURITY_ACTION_RE = /LOGIN|MFA|PASSWORD|SESSION|REVOKE|SUSPENSION|EXCLU/i;

export function buildRealNotifications(input: {
  authenticated: boolean;
  mfaEnabled?: boolean;
  activeSessionCount?: number;
  activity?: readonly ActivityEventLike[];
}): ProductNotification[] {
  const items: ProductNotification[] = [
    {
      id: "sys-homolog-fcred",
      category: "system",
      categoryLabel: "Sistema",
      title: "Ambiente de homologação com créditos FCRED",
      summary: "Todas as demonstrações operam sem dinheiro real, depósitos ou saques.",
      detail:
        "A plataforma Esmeralda Bet encontra-se em homologação privada utilizando exclusivamente créditos demonstrativos FCRED.",
      createdAt: new Date().toISOString(),
      actionHref: "/account/support",
      actionLabel: "Ver ajuda",
    },
  ];

  if (!input.authenticated) {
    items.push({
      id: "acc-signin-info",
      category: "account",
      categoryLabel: "Conta",
      title: "Entre ou crie sua conta de homologação",
      summary: "Salve favoritos, preferências de áudio e gerencie sessões na Central da Conta.",
      detail: "O cadastro utiliza dados sintéticos de homologação com proteção por sessão segura.",
      createdAt: new Date().toISOString(),
      actionHref: "/login",
      actionLabel: "Entrar",
    });
    return items;
  }

  if (input.mfaEnabled === false) {
    items.push({
      id: "sec-mfa-recommended",
      category: "security",
      categoryLabel: "Segurança",
      title: "Ative a verificação em duas etapas (MFA)",
      summary: "Proteja o acesso à sua conta com código temporário TOTP.",
      detail: "Você pode habilitar e gerenciar seu autenticador diretamente em Segurança da Conta.",
      createdAt: new Date().toISOString(),
      actionHref: "/account/security",
      actionLabel: "Configurar MFA",
    });
  }

  if (typeof input.activeSessionCount === "number" && input.activeSessionCount > 1) {
    items.push({
      id: "sec-multi-sessions",
      category: "security",
      categoryLabel: "Segurança",
      title: `${input.activeSessionCount} sessões ativas registradas`,
      summary: "Revise dispositivos conectados e encerre sessões que não reconhecer.",
      detail: "A listagem de sessões ativas permite revogação individual ou encerramento geral.",
      createdAt: new Date().toISOString(),
      actionHref: "/account/security",
      actionLabel: "Revisar sessões",
    });
  }

  for (const ev of (input.activity ?? []).slice(0, 6)) {
    const isSecurity = SECURITY_ACTION_RE.test(ev.action);
    items.push({
      id: `act-${ev.id}`,
      category: isSecurity ? "security" : "account",
      categoryLabel: isSecurity ? "Segurança" : "Conta",
      title: humanizeAccountAction(ev.action),
      summary: `${ev.outcome === "ALLOWED" || ev.outcome === "SUCCESS" ? "Confirmado" : "Registrado"} em ${ev.resource_type.toLowerCase()}.`,
      detail: `Evento registrado na sua conta (${ev.outcome === "ALLOWED" || ev.outcome === "SUCCESS" ? "confirmado" : "com atenção"}).`,
      createdAt: ev.created_at,
      actionHref: "/account/history",
      actionLabel: "Ver histórico",
    });
  }

  return items;
}

export function humanizeAccountAction(action: string): string {
  const map: Record<string, string> = {
    AUTH_LOGIN: "Início de sessão",
    AUTH_LOGOUT: "Sessão encerrada",
    AUTH_REGISTER: "Cadastro concluído",
    AUTH_MFA_ENABLE: "Verificação MFA ativada",
    AUTH_MFA_DISABLE: "Verificação MFA desativada",
    AUTH_PASSWORD_CHANGE: "Senha alterada",
    PAM_PROFILE_UPDATE: "Dados pessoais atualizados",
    PAM_PRIVACY_UPDATE: "Preferências de privacidade salvas",
    PAM_LIMITS_UPDATE: "Limites de uso atualizados",
    PAM_SESSION_REVOKE: "Sessão revogada",
  };
  return map[action] ?? action.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}
