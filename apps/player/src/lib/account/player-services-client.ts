import { playerFetch } from "@/lib/client/api";

export type TicketCategory =
  | "ACCESS_ISSUE"
  | "MY_ACCOUNT"
  | "SECURITY"
  | "TECHNICAL_ERROR"
  | "PRIVACY"
  | "SUGGESTIONS"
  | "OTHER";
export type TicketStatus = "OPEN" | "IN_PROGRESS" | "WAITING_USER" | "RESOLVED" | "CLOSED";
export type TicketPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type OperationalNotificationType =
  | "SUPPORT_REPLY"
  | "TICKET_STATUS"
  | "SECURITY_CHANGE"
  | "ACCOUNT_UPDATE"
  | "INSTITUTIONAL_NOTICE";
export type NotificationStatus = "UNREAD" | "READ" | "ARCHIVED";

export interface ServerPreferences {
  theme: "dark" | "light";
  locale: "pt-BR" | "en-US";
  avatarStyle: "initials" | "emerald" | "gold";
  soundEnabled: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  masterVolume: number;
  graphicsQuality: "high" | "eco";
  reducedMotion: boolean;
  favoriteIds: string[];
  recentGameIds: string[];
  notifySupportReply: boolean;
  notifyTicketStatus: boolean;
  notifySecurity: boolean;
  notifyAccount: boolean;
  notifyInstitutional: boolean;
  updatedAt: string;
}

export interface AvatarMeta {
  hasAvatar: boolean;
  mimeType: string | null;
  byteSize: number | null;
  width: number | null;
  height: number | null;
  version: number;
  updatedAt: string | null;
}

export interface OperationalNotification {
  id: string;
  type: OperationalNotificationType;
  title: string;
  body: string;
  href: string;
  status: NotificationStatus;
  related_ticket_id: string | null;
  created_at: string;
  read_at: string | null;
  archived_at: string | null;
}

export interface SupportTicketSummary {
  id: string;
  protocol_code: string;
  category: TicketCategory;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  reopened_count: number;
  created_at: string;
  updated_at: string;
  message_count?: number;
  attachment_count?: number;
}

export interface SupportAttachmentDto {
  id: string;
  ticket_id: string;
  original_name: string;
  mime_type: string;
  byte_size: number;
  scan_status: string;
  quarantine_status: string;
  created_at: string;
}

export interface SupportTicketDetailResponse {
  ticket: SupportTicketSummary;
  messages: Array<{ id: string; sender_id: string; sender_role: string; sender_name: string; body: string; created_at: string }>;
  attachments: SupportAttachmentDto[];
  history: Array<{ id: string; from_status: string; to_status: string; changed_by_role: string; note: string; created_at: string }>;
}

export const SUPPORT_CATEGORY_LABELS: Record<TicketCategory, string> = {
  ACCESS_ISSUE: "Problemas de acesso",
  MY_ACCOUNT: "Minha conta",
  SECURITY: "Segurança",
  TECHNICAL_ERROR: "Erro técnico",
  PRIVACY: "Privacidade",
  SUGGESTIONS: "Sugestões",
  OTHER: "Outros",
};

export const SUPPORT_STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: "Aberto",
  IN_PROGRESS: "Em atendimento",
  WAITING_USER: "Aguardando usuário",
  RESOLVED: "Resolvido",
  CLOSED: "Encerrado",
};

export const SUPPORT_PRIORITY_LABELS: Record<TicketPriority, string> = {
  LOW: "Baixa",
  MEDIUM: "Média",
  HIGH: "Alta",
  URGENT: "Urgente",
};

export type AttachmentScanMeta = {
  label: string;
  detail: string;
  tone: "neutral" | "primary" | "warning" | "success" | "danger";
  downloadAllowed: boolean;
};

export const SUPPORT_SCAN_STATUS_META: Record<string, AttachmentScanMeta> = {
  PENDING_SCAN: {
    label: "Aguardando análise",
    detail: "Arquivo mantido em quarentena até verificação antivírus.",
    tone: "warning",
    downloadAllowed: false,
  },
  SCANNING: {
    label: "Em análise",
    detail: "Verificação de segurança em andamento.",
    tone: "primary",
    downloadAllowed: false,
  },
  CLEAN: {
    label: "Disponível",
    detail: "Anexo aprovado na verificação e liberado para download.",
    tone: "success",
    downloadAllowed: true,
  },
  INFECTED: {
    label: "Bloqueado",
    detail: "Anexo bloqueado por assinatura incompatível com a política de segurança.",
    tone: "danger",
    downloadAllowed: false,
  },
  SCAN_FAILED: {
    label: "Falha temporária",
    detail: "Análise indisponível no momento; arquivo mantido em quarentena.",
    tone: "warning",
    downloadAllowed: false,
  },
  QUARANTINED: {
    label: "Em quarentena",
    detail: "Download indisponível até liberação pela análise.",
    tone: "warning",
    downloadAllowed: false,
  },
};

export function getSupportScanStatusMeta(status: string): AttachmentScanMeta {
  return (
    SUPPORT_SCAN_STATUS_META[status] ?? {
      label: "Em quarentena",
      detail: "Arquivo mantido em quarentena até verificação.",
      tone: "warning",
      downloadAllowed: false,
    }
  );
}

export const NOTIFICATION_TYPE_LABELS: Record<OperationalNotificationType, string> = {
  SUPPORT_REPLY: "Resposta de suporte",
  TICKET_STATUS: "Atualização de chamado",
  SECURITY_CHANGE: "Alteração de segurança",
  ACCOUNT_UPDATE: "Atualização de conta",
  INSTITUTIONAL_NOTICE: "Aviso institucional",
};

export const PLAYER_SERVICES_KEYS = {
  preferences: (actorId?: string | null) => ["pam", "preferences", actorId ?? "anon"] as const,
  avatarMeta: (actorId?: string | null) => ["pam", "avatar", "meta", actorId ?? "anon"] as const,
  notificationBadge: (actorId?: string | null) => ["pam", "notifications", "badge", actorId ?? "anon"] as const,
  notifications: (status?: string, type?: string, page?: number) =>
    ["pam", "notifications", status ?? "active", type ?? "all", page ?? 1] as const,
  tickets: (status?: string, category?: string, page?: number) =>
    ["pam", "support", "tickets", status ?? "all", category ?? "all", page ?? 1] as const,
  ticketDetail: (id: string) => ["pam", "support", "ticket", id] as const,
};

export function fetchPreferences() {
  return playerFetch<{ preferences: ServerPreferences }>("/api/pam/preferences");
}

export function patchPreferences(patch: Partial<Omit<ServerPreferences, "updatedAt">>) {
  return playerFetch<{ preferences: ServerPreferences }>("/api/pam/preferences", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function fetchAvatarMeta() {
  return playerFetch<{ avatar: AvatarMeta }>("/api/pam/avatar?format=meta");
}

export function removeAvatar() {
  return playerFetch<{ avatar: AvatarMeta }>("/api/pam/avatar", { method: "DELETE" });
}

export function fetchNotifications(params: { status?: string; type?: string; page?: number; pageSize?: number }) {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.type) qs.set("type", params.type);
  qs.set("page", String(params.page ?? 1));
  qs.set("pageSize", String(params.pageSize ?? 15));
  return playerFetch<{
    items: OperationalNotification[];
    unreadCount: number;
    page: number;
    pageSize: number;
    total: number;
  }>(`/api/pam/notifications?${qs.toString()}`);
}

export function updateNotificationStatus(id: string, status: NotificationStatus) {
  return playerFetch<{ notification: OperationalNotification }>(`/api/pam/notifications/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function markAllNotificationsRead() {
  return playerFetch<{ markedCount: number; unreadCount: number }>("/api/pam/notifications/read-all", {
    method: "POST",
  });
}
