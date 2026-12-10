"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { PRODUCT_CATALOG_ITEMS } from "@/config/product-catalog";
import { humanizeAccountAction } from "@/lib/account/notifications";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { cn } from "@/lib/cn";
import { formatDateTimePtBr, formatFcredMinor } from "@/lib/format/fcred";
import { useUiStore } from "@/stores/ui-store";

type HistoryCategory = "activities" | "sessions" | "access" | "demos" | "security";

interface ActivityRecord {
  id: string;
  created_at: string;
  action: string;
  resource_type: string;
  outcome: string;
}

interface SessionRow {
  id: string;
  user_agent_label: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
  isCurrent: boolean;
}

interface HistoryPayload {
  currency: "FCRED";
  ledger: {
    items: Array<{
      transaction_id: string;
      transaction_type: string;
      description: string;
      direction: "DEBIT" | "CREDIT";
      amount: number;
      balance_after: number;
      created_at: string;
    }>;
    nextCursor: number | null;
    hasMore: boolean;
  };
  rounds: Array<{
    id: string;
    game_code: string;
    status: string;
    wager_credits: number;
    payout_credits: number;
    created_at: string;
  }>;
}

interface UnifiedHistoryRow {
  id: string;
  title: string;
  summary: string;
  statusLabel: string;
  tone: "success" | "warning" | "danger" | "primary";
  createdAt: string;
  details: string[];
}

const CATEGORIES: ReadonlyArray<{ key: HistoryCategory; label: string }> = [
  { key: "activities", label: "Atividades recentes" },
  { key: "sessions", label: "Sessões" },
  { key: "access", label: "Histórico de acesso" },
  { key: "demos", label: "Demonstrações" },
  { key: "security", label: "Alterações de segurança" },
];

const ACCESS_RE = /LOGIN|LOGOUT|SESSION/i;
const SECURITY_RE = /PASSWORD|MFA|REVOKE|SUSPENSION|EXCLU|CLOSE|PRIVACY|LIMIT/i;
const PAGE_SIZE = 6;

export function HistorySection({ nextPath = "/account/history" }: { nextPath?: string }) {
  const [category, setCategory] = useState<HistoryCategory>("activities");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [cursorStack, setCursorStack] = useState<number[]>([]);
  const recentGameIds = useUiStore((s) => s.recentGameIds);
  const currentCursor = cursorStack[cursorStack.length - 1];

  const activityQuery = useQuery({
    queryKey: ["pam", "activity"],
    queryFn: () => playerFetch<{ activity: ActivityRecord[] }>("/api/pam/activity"),
    retry: false,
  });

  const sessionsQuery = useQuery({
    queryKey: ["pam", "sessions"],
    queryFn: () => playerFetch<{ sessions: SessionRow[] }>("/api/pam/sessions"),
    retry: false,
  });

  const historyQuery = useQuery({
    queryKey: ["history", currentCursor ?? 0],
    queryFn: () =>
      playerFetch<HistoryPayload>(
        currentCursor ? `/api/history?cursor=${currentCursor}&limit=10` : "/api/history?limit=10",
      ),
    retry: false,
  });

  const isAuthError = [activityQuery.error, sessionsQuery.error, historyQuery.error].some(
    (err) => err instanceof ApiClientError && (err.status === 401 || err.status === 403),
  );

  const rows = useMemo<UnifiedHistoryRow[]>(() => {
    const activities = activityQuery.data?.activity ?? [];
    const sessions = sessionsQuery.data?.sessions ?? [];
    const rounds = historyQuery.data?.rounds ?? [];
    const ledger = historyQuery.data?.ledger.items ?? [];

    if (category === "activities") {
      return activities.map((ev) => ({
        id: `act-${ev.id}`,
        title: humanizeAccountAction(ev.action),
        summary: `Categoria: ${ev.resource_type.toLowerCase()}`,
        statusLabel: ev.outcome === "SUCCESS" || ev.outcome === "ALLOWED" ? "Concluído" : "Registrado",
        tone: ev.outcome === "SUCCESS" || ev.outcome === "ALLOWED" ? "success" : "warning",
        createdAt: ev.created_at,
        details: [
          `Recurso associado: ${ev.resource_type}`,
          `Data e hora: ${formatDateTimePtBr(ev.created_at)}`,
        ],
      }));
    }

    if (category === "sessions") {
      return sessions.map((s) => ({
        id: `ses-${s.id}`,
        title: s.user_agent_label || "Dispositivo navegador",
        summary: s.isCurrent ? "Sessão atual ativa" : s.revoked_at ? "Sessão encerrada" : "Sessão ativa",
        statusLabel: s.revoked_at ? "Encerrada" : "Ativa",
        tone: s.revoked_at ? "danger" : "success",
        createdAt: s.last_active_at || s.created_at,
        details: [
          `Início da sessão: ${formatDateTimePtBr(s.created_at)}`,
          `Última atividade: ${formatDateTimePtBr(s.last_active_at)}`,
          `Expira em: ${formatDateTimePtBr(s.expires_at)}`,
        ],
      }));
    }

    if (category === "access") {
      return activities
        .filter((ev) => ACCESS_RE.test(ev.action))
        .map((ev) => ({
          id: `acc-${ev.id}`,
          title: humanizeAccountAction(ev.action),
          summary: ev.outcome === "SUCCESS" ? "Acesso validado" : "Tentativa bloqueada ou recusada",
          statusLabel: ev.outcome === "SUCCESS" ? "Autorizado" : "Recusado",
          tone: ev.outcome === "SUCCESS" ? "success" : "warning",
          createdAt: ev.created_at,
          details: [`Registro de autenticação em ${formatDateTimePtBr(ev.created_at)}`],
        }));
    }

    if (category === "security") {
      return activities
        .filter((ev) => SECURITY_RE.test(ev.action))
        .map((ev) => ({
          id: `sec-${ev.id}`,
          title: humanizeAccountAction(ev.action),
          summary: "Alteração de segurança e controles da conta",
          statusLabel: ev.outcome === "SUCCESS" ? "Aplicado" : "Registrado",
          tone: "primary",
          createdAt: ev.created_at,
          details: [`Data da alteração: ${formatDateTimePtBr(ev.created_at)}`],
        }));
    }

    const roundRows: UnifiedHistoryRow[] = rounds.map((r) => ({
      id: `rnd-${r.id}`,
      title: `Demonstração · ${r.game_code}`,
      summary: `Créditos de demonstração: ${formatFcredMinor(r.wager_credits)} · Retorno FCRED: ${formatFcredMinor(r.payout_credits)}`,
      statusLabel: "Demonstração FCRED",
      tone: "primary",
      createdAt: r.created_at,
      details: [
        "Operação realizada exclusivamente com créditos virtuais FCRED sem valor financeiro.",
        `Estado da rodada: ${r.status}`,
      ],
    }));

    const ledgerRows: UnifiedHistoryRow[] = ledger.map((item) => ({
      id: `ldg-${item.transaction_id}`,
      title: item.description || "Movimentação demonstrativa FCRED",
      summary: `Variação FCRED: ${item.direction === "CREDIT" ? "+" : "-"}${formatFcredMinor(item.amount)}`,
      statusLabel: "Registro FCRED",
      tone: item.direction === "CREDIT" ? "success" : "warning",
      createdAt: item.created_at,
      details: [
        `Saldo FCRED após registro: ${formatFcredMinor(item.balance_after)}`,
        "Créditos virtuais exclusivos de homologação (não representam dinheiro real).",
      ],
    }));

    const recentRows: UnifiedHistoryRow[] = recentGameIds
      .map((id) => PRODUCT_CATALOG_ITEMS.find((g) => g.id === id))
      .filter((g): g is NonNullable<typeof g> => Boolean(g))
      .map((g) => ({
        id: `vis-${g.id}`,
        title: `Visualização recente · ${g.title}`,
        summary: g.categoryLabel,
        statusLabel: "Visitado",
        tone: "primary",
        createdAt: new Date().toISOString(),
        details: [`Título disponível em ${g.href} para testes visuais sem dinheiro real.`],
      }));

    return [...roundRows, ...ledgerRows, ...recentRows];
  }, [category, activityQuery.data, sessionsQuery.data, historyQuery.data, recentGameIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.title.toLowerCase().includes(q) || r.summary.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (activityQuery.isLoading && sessionsQuery.isLoading) {
    return <Skeleton className="h-56 rounded-xl" />;
  }

  if (isAuthError) {
    return (
      <EmptyState
        title="Autenticação necessária"
        description="Entre na sua conta para consultar atividades recentes, acessos, alterações de segurança e registros FCRED."
        action={
          <Link
            href={`/login?next=${encodeURIComponent(nextPath)}`}
            className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[var(--primary-foreground)]"
          >
            Entrar na conta
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <AlertBanner
        kind="info"
        title="Registros de homologação sem valor monetário"
        detail="Todas as movimentações FCRED exibidas abaixo são exclusivamente demonstrativas e não configuram transações financeiras reais."
      />

      <Card>
        <CardHeader title="Histórico da conta" subtitle="Filtre por categoria, busque registros e expanda os detalhes." />

        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Categorias de histórico">
            {CATEGORIES.map((cat) => {
              const active = category === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setCategory(cat.key);
                    setPage(1);
                  }}
                  className={cn(
                    "min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-colors duration-150 sm:text-sm",
                    active
                      ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                  )}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <label className="relative flex h-11 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--muted-foreground)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filtrar registros por palavra-chave..."
              aria-label="Filtrar histórico"
              className="h-full w-full bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
            />
          </label>

          {pageItems.length === 0 ? (
            <EmptyState
              title="Nenhum registro encontrado"
              description="Não há eventos registrados nesta categoria ou para o filtro informado."
            />
          ) : (
            <ul className="space-y-2.5">
              {pageItems.map((item) => (
                <li key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--foreground)]">{item.title}</p>
                        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                          {formatDateTimePtBr(item.createdAt)} · {item.summary}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge tone={item.tone}>{item.statusLabel}</Badge>
                        <ChevronDown
                          aria-hidden="true"
                          className="h-4 w-4 text-[var(--muted-foreground)] transition-transform group-open:rotate-180"
                        />
                      </div>
                    </summary>
                    <div className="mt-3 space-y-1 border-t border-[var(--border)] pt-2.5 text-xs text-[var(--muted-foreground)]">
                      {item.details.map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[var(--muted-foreground)]">
            <span>
              Página {safePage} de {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </Button>
              <Button
                variant="secondary"
                disabled={safePage >= totalPages && !(category === "demos" && historyQuery.data?.ledger.hasMore)}
                onClick={() => {
                  if (safePage < totalPages) {
                    setPage((p) => p + 1);
                  } else if (category === "demos" && historyQuery.data?.ledger.nextCursor) {
                    setCursorStack((s) => [...s, historyQuery.data.ledger.nextCursor!]);
                    setPage(1);
                  }
                }}
              >
                Próxima
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
