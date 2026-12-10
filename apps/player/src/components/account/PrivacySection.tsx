"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

interface PrivacyData {
  marketing_opt_in: number;
  analytics_opt_in: number;
  personalized_offers_opt_in: number;
  session_anomaly_alerts: number;
}

export function PrivacySection({ nextPath = "/account/privacy" }: { nextPath?: string }) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const privacyQuery = useQuery({
    queryKey: ["pam", "privacy"],
    queryFn: () => playerFetch<{ privacy: PrivacyData }>("/api/pam/privacy"),
    retry: false,
  });

  const privacy = privacyQuery.data?.privacy;
  const isAuthError =
    privacyQuery.error instanceof ApiClientError &&
    (privacyQuery.error.status === 401 || privacyQuery.error.status === 403);

  async function togglePrivacy(
    field: "marketingOptIn" | "analyticsOptIn" | "personalizedOffersOptIn" | "sessionAnomalyAlerts",
    nextValue: boolean,
  ) {
    try {
      await playerFetch("/api/pam/privacy", {
        method: "PATCH",
        body: JSON.stringify({ [field]: nextValue }),
      });
      await queryClient.invalidateQueries({ queryKey: ["pam", "privacy"] });
      // A telemetria opcional reavalia o consentimento no servidor e descarta a fila se ele mudou.
      window.dispatchEvent(new Event("cz:analytics-consent"));
      pushToast({ kind: "success", title: "Preferência de privacidade salva" });
    } catch (err) {
      pushToast({
        kind: "error",
        title: "Falha ao atualizar privacidade",
        detail: err instanceof Error ? err.message : undefined,
      });
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Tratamento de dados e segurança"
          subtitle="Transparência sobre como suas informações são protegidas na Esmeralda Bet."
        />
        <div className="space-y-2.5 text-sm leading-relaxed text-[var(--muted-foreground)]">
          <p>
            Durante a etapa de homologação, utilize apenas identidades sintéticas e dados de teste, sem documentos ou
            informações bancárias reais.
          </p>
          <p>
            A autenticação utiliza cookies seguros HttpOnly protegidos no servidor, sem armazenamento de tokens de
            acesso em localStorage.
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/account/support"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            Solicitar informações via suporte
          </Link>
          <Link
            href="/account/notifications"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            Gerenciar notificações
          </Link>
        </div>
      </Card>

      {privacyQuery.isLoading ? (
        <Skeleton className="h-44 rounded-xl" />
      ) : isAuthError || !privacy ? (
        <EmptyState
          title="Entre na sua conta para gerenciar consentimentos"
          description="As preferências individuais de privacidade ficam vinculadas ao titular autenticado."
          action={
            <Link
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[var(--primary-foreground)]"
            >
              Entrar na conta
            </Link>
          }
        />
      ) : (
        <Card>
          <CardHeader
            title="Preferências de privacidade e notificações"
            subtitle="Você pode ativar ou revogar cada consentimento a qualquer momento."
          />
          <div className="grid gap-3 md:grid-cols-2">
            <Switch
              label="Alertas de segurança de sessão"
              description="Avisos quando houver eventos relevantes de autenticação."
              checked={Boolean(privacy.session_anomaly_alerts)}
              onChange={(next) => void togglePrivacy("sessionAnomalyAlerts", next)}
            />
            <Switch
              label="Telemetria opcional de uso e desempenho"
              description="Páginas e demonstrações abertas, erros e tempo de carregamento, só em agregados e sem dados pessoais. Desligada por padrão; GPC/Do Not Track também desligam."
              checked={Boolean(privacy.analytics_opt_in)}
              onChange={(next) => void togglePrivacy("analyticsOptIn", next)}
            />
            <Switch
              label="Comunicações informativas da conta"
              description="Avisos sobre atualizações de serviço em homologação."
              checked={Boolean(privacy.marketing_opt_in)}
              onChange={(next) => void togglePrivacy("marketingOptIn", next)}
            />
            <Switch
              label="Personalização de vitrine"
              description="Ordenação de experiências com base em sua atividade recente."
              checked={Boolean(privacy.personalized_offers_opt_in)}
              onChange={(next) => void togglePrivacy("personalizedOffersOptIn", next)}
            />
          </div>
          <AlertBanner
            kind="info"
            title="Sem dark patterns"
            detail="Todas as opções acima são reversíveis imediatamente com um único clique."
            className="mt-4"
          />
        </Card>
      )}
    </div>
  );
}
