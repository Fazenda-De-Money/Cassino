import { getDb } from "@/db";
import type { CmsCapability } from "@/lib/cms/access";
import { ensureCmsSchema } from "@/lib/cms/service";
import { ServiceError } from "@/lib/services/auth-service";
import { type DayRange, adminActivity, authFailures, availability, contentAudit, contentPublished, summary } from "./query";
import { getAnalyticsDb } from "./store";

/** Relatórios operacionais: só agregados e trilhas administrativas. Nenhum relatório por jogador, perdas ou resultados. */
export const REPORTS = {
  access: { label: "Acessos agregados", capability: "analytics.read" },
  availability: { label: "Disponibilidade", capability: "analytics.read" },
  errors: { label: "Erros", capability: "analytics.read" },
  performance: { label: "Performance", capability: "analytics.read" },
  "auth-failures": { label: "Falhas de autenticação (agregado)", capability: "analytics.read" },
  "content-published": { label: "Conteúdo publicado", capability: "content.read" },
  "content-audit": { label: "Auditoria de conteúdo", capability: "reports.audit" },
  "admin-activity": { label: "Atividade administrativa autorizada", capability: "reports.audit" },
} as const satisfies Record<string, { label: string; capability: CmsCapability }>;
export type ReportKey = keyof typeof REPORTS;

export function isReportKey(k: string | null): k is ReportKey {
  return !!k && Object.hasOwn(REPORTS, k);
}

export function buildReport(key: ReportKey, range: DayRange): Record<string, unknown>[] {
  const pam = getDb();
  const an = getAnalyticsDb();
  switch (key) {
    case "access": {
      const s = summary(an, range);
      return [
        ...s.topPages.map((p) => ({ tipo: "pagina", rota: p.route, visualizacoes: p.views ?? `<${s.meta.kAnonymity}`, sessoes: p.sessions ?? `<${s.meta.kAnonymity}` })),
        ...s.topDemos.map((p) => ({ tipo: "demo", rota: p.route, visualizacoes: p.views ?? `<${s.meta.kAnonymity}`, sessoes: p.sessions ?? `<${s.meta.kAnonymity}` })),
      ];
    }
    case "availability":
      return availability(an, range);
    case "errors":
      return summary(an, range).errors as Record<string, unknown>[];
    case "performance":
      return summary(an, range).performance as Record<string, unknown>[];
    case "auth-failures":
      return authFailures(pam, range);
    case "content-published":
      ensureCmsSchema(pam);
      return contentPublished(pam) as Record<string, unknown>[];
    case "content-audit":
      ensureCmsSchema(pam);
      return contentAudit(pam, range) as Record<string, unknown>[];
    case "admin-activity":
      return adminActivity(pam, range) as Record<string, unknown>[];
    default:
      throw new ServiceError(400, "REPORT_UNKNOWN", "Relatório inexistente.");
  }
}
