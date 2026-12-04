"use client";

import { useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { Tooltip } from "@/components/ui/Tooltip";
import { useUiStore } from "@/stores/ui-store";

/** Seções Cards, Modais, Skeletons, Toasts, Empty, Error, Tabs e Tooltips do Storybook Esmeralda. */
export function StorybookFeedbackSections() {
  const pushToast = useUiStore((s) => s.pushToast);
  const [modalKind, setModalKind] = useState<"standard" | "destructive" | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  return (
    <div className="space-y-8">
      <section id="sb-cards" aria-labelledby="sb-cards-title" className="space-y-4">
        <h2 id="sb-cards-title" className="text-xl font-bold text-[var(--foreground)]">
          4. Cards
        </h2>
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader title="Padrão" subtitle="Superfície elevada 1" action={<Badge tone="neutral">Default</Badge>} />
            <p className="text-sm text-[var(--muted-foreground)]">Conteúdo editorial curto de modelo.</p>
          </Card>

          <Card className="border-[var(--primary)] transition-colors duration-150">
            <CardHeader title="Hover / Destaque" subtitle="Borda ativa Esmeralda" action={<Badge tone="primary">Destaque</Badge>} />
            <p className="text-sm text-[var(--muted-foreground)]">Realce de foco visual sem poluição.</p>
          </Card>

          <Card>
            <CardHeader title="Carregando" subtitle="Reserva de altura" action={<Badge tone="neutral">Loading</Badge>} />
            <div className="space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-16" />
            </div>
          </Card>

          <Card className="border-[var(--destructive)]/60">
            <CardHeader title="Indisponível" subtitle="Falha isolada" action={<Badge tone="danger">Error</Badge>} />
            <p className="text-sm text-[var(--muted-foreground)]">Serviço fora do ar identificado sem dados fictícios.</p>
          </Card>
        </div>
      </section>

      <section id="sb-modals" aria-labelledby="sb-modals-title" className="space-y-4">
        <h2 id="sb-modals-title" className="text-xl font-bold text-[var(--foreground)]">
          5. Modais
        </h2>
        <Card>
          <CardHeader title="Diálogos acessíveis" subtitle="Foco inicial automático e fechamento via Escape ou backdrop." />
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => setModalKind("standard")}>
              Abrir modal de confirmação
            </Button>
            <Button variant="destructive" onClick={() => setModalKind("destructive")}>
              Abrir modal restritivo
            </Button>
          </div>
        </Card>

        <Modal
          open={modalKind !== null}
          title={modalKind === "destructive" ? "Revogar outras sessões?" : "Confirmar demonstração"}
          description="Exemplo interativo de diálogo acessível com foco gerenciado."
          onClose={() => setModalKind(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setModalKind(null)}>
                Cancelar
              </Button>
              <Button
                variant={modalKind === "destructive" ? "destructive" : "primary"}
                onClick={() => {
                  pushToast({ kind: "info", title: "Ação do modal confirmada" });
                  setModalKind(null);
                }}
              >
                Confirmar
              </Button>
            </>
          }
        >
          <p className="text-sm text-[var(--muted-foreground)]">
            Pressione Escape ou clique fora da janela para testar o encerramento acessível.
          </p>
        </Modal>
      </section>

      <section id="sb-skeletons" aria-labelledby="sb-skeletons-title" className="space-y-4">
        <h2 id="sb-skeletons-title" className="text-xl font-bold text-[var(--foreground)]">
          6. Skeletons
        </h2>
        <Card>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Texto e título</p>
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Card ilustrado</p>
              <Skeleton className="h-28 rounded-[10px]" />
            </div>
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Linhas de tabela</p>
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          </div>
        </Card>
      </section>

      <section id="sb-toasts" aria-labelledby="sb-toasts-title" className="space-y-4">
        <h2 id="sb-toasts-title" className="text-xl font-bold text-[var(--foreground)]">
          7. Toasts
        </h2>
        <Card>
          <CardHeader title="Notificações vivas (aria-live polite)" subtitle="Dispare para visualizar no canto inferior direito." />
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" onClick={() => pushToast({ kind: "info", title: "Informação neutra", detail: "Estado informativo no ambiente local." })}>
              Disparar Info
            </Button>
            <Button variant="primary" onClick={() => pushToast({ kind: "success", title: "Operação confirmada", detail: "Preferência salva com sucesso." })}>
              Disparar Sucesso
            </Button>
            <Button variant="secondary" onClick={() => pushToast({ kind: "warning", title: "Atenção ao limite", detail: "Aguarde antes de reenviar." })}>
              Disparar Aviso
            </Button>
            <Button variant="destructive" onClick={() => pushToast({ kind: "error", title: "Erro recuperável", detail: "Verifique sua conexão local." })}>
              Disparar Erro
            </Button>
          </div>
        </Card>
      </section>

      <section id="sb-empty-error" aria-labelledby="sb-empty-title" className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 id="sb-empty-title" className="text-xl font-bold text-[var(--foreground)]">
            8. Empty States
          </h2>
          <EmptyState
            title="Nenhum modelo corresponde aos filtros"
            description="Estado vazio com explicação clara e ação direta de recuperação."
            action={
              <Button variant="primary" onClick={() => pushToast({ kind: "info", title: "Filtros restaurados" })}>
                Limpar filtros
              </Button>
            }
          />
        </div>

        <div id="sb-errors" className="space-y-3">
          <h2 className="text-xl font-bold text-[var(--foreground)]">9. Error States</h2>
          <Card className="space-y-3">
            <AlertBanner
              kind="error"
              title="Serviço indisponível no momento"
              detail={`Falha de rede simulada sem ocultar erro nem fabricar dados (tentativas: ${retryCount}).`}
            />
            <AlertBanner kind="warning" title="Limite temporário atingido" detail="Resposta neutra com instrução de espera." />
            <Button variant="secondary" onClick={() => setRetryCount((c) => c + 1)}>
              Tentar novamente ({retryCount})
            </Button>
          </Card>
        </div>
      </section>

      <section id="sb-tabs-tooltips" aria-labelledby="sb-tabs-title" className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <h2 id="sb-tabs-title" className="text-xl font-bold text-[var(--foreground)]">
            10. Tabs
          </h2>
          <Tabs
            ariaLabel="Exemplo de abas no Storybook"
            items={[
              {
                id: "resumo",
                label: "Resumo",
                badge: "Ativo",
                content: <p className="text-sm text-[var(--muted-foreground)]">Navegação WAI-ARIA com setas esquerda/direita, Home e End.</p>,
              },
              {
                id: "regras",
                label: "Regras",
                content: <p className="text-sm text-[var(--muted-foreground)]">Painel acessível com foco e contraste AA nos temas escuro e claro.</p>,
              },
              {
                id: "bloqueado",
                label: "Indisponível",
                disabled: true,
                content: <p className="text-sm">Estado desabilitado.</p>,
              },
            ]}
          />
        </div>

        <div id="sb-tooltips" className="space-y-3">
          <h2 className="text-xl font-bold text-[var(--foreground)]">11. Tooltips</h2>
          <Card>
            <CardHeader title="Ajuda contextual por foco ou hover" subtitle="Pressione Tab para focar e Escape para fechar." />
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1 text-sm text-[var(--foreground)]">
                <span>Créditos FCRED</span>
                <Tooltip label="Explicar créditos FCRED" content="FCRED representa créditos sintéticos educacionais sem qualquer valor monetário." />
              </div>
              <div className="flex items-center gap-1 text-sm text-[var(--foreground)]">
                <span>Contrato congelado</span>
                <Tooltip label="Explicar CATALOG_V1" content="Metadados imutáveis aprovados para os 4 modelos do laboratório." />
              </div>
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
