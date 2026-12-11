"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  type AdminOperator,
  type AdminTicketDetailData,
  AdminTicketDetailPanel,
} from "@/components/support/AdminTicketDetailPanel";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, Button, Input, KpiCard, SectionPanel, Select } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface AdminTicketRow {
  id: string;
  protocol_code: string;
  category: string;
  subject: string;
  status: string;
  priority: string;
  assigned_to: string | null;
  assignee_name: string | null;
  user_display_name: string;
  user_email_masked: string;
  updated_at: string;
}

interface QueueResponse {
  items: AdminTicketRow[];
  counters: {
    OPEN: number;
    IN_PROGRESS: number;
    WAITING_USER: number;
    RESOLVED: number;
    CLOSED: number;
    total: number;
  };
  operators: AdminOperator[];
  page: number;
  pageSize: number;
  total: number;
}

function SupportConsoleContent() {
  const [queue, setQueue] = useState<QueueResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminTicketDetailData | null>(null);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "12" });
      if (q.trim()) qs.set("q", q.trim());
      if (status) qs.set("status", status);
      if (category) qs.set("category", category);
      if (priority) qs.set("priority", priority);
      if (assignedTo) qs.set("assignedTo", assignedTo);
      const data = await apiFetch<QueueResponse>(`/api/v1/admin/support/tickets?${qs.toString()}`);
      setQueue(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao carregar fila de suporte.");
    } finally {
      setLoading(false);
    }
  }, [page, q, status, category, priority, assignedTo]);

  const loadDetail = useCallback(async (ticketId: string) => {
    try {
      const data = await apiFetch<AdminTicketDetailData>(`/api/v1/admin/support/tickets/${encodeURIComponent(ticketId)}`);
      setDetail(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao carregar detalhes do chamado.");
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void loadQueue(), 0);
    return () => clearTimeout(t);
  }, [loadQueue]);

  useEffect(() => {
    if (!selectedId) return;
    const t = setTimeout(() => void loadDetail(selectedId), 0);
    return () => clearTimeout(t);
  }, [selectedId, loadDetail]);

  const counters = queue?.counters ?? { OPEN: 0, IN_PROGRESS: 0, WAITING_USER: 0, RESOLVED: 0, CLOSED: 0, total: 0 };
  const activeDetail = selectedId && detail?.ticket.id === selectedId ? detail : null;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Abertos" value={counters.OPEN} hint="Chamados aguardando triagem inicial" />
        <KpiCard label="Em atendimento" value={counters.IN_PROGRESS} hint="Em análise pela equipe" />
        <KpiCard label="Aguardando usuário" value={counters.WAITING_USER} hint="Respondidos pela operação" />
        <KpiCard label="Resolvidos" value={counters.RESOLVED} hint={`Total geral: ${counters.total}`} />
      </div>

      {error ? <AlertBanner kind="error" title="Erro no módulo de suporte" detail={error} /> : null}

      <SectionPanel
        title="Fila de Chamados"
        subtitle="Triagem, atribuição, notas internas e respostas auditadas."
      >
        <div className="mb-4 grid gap-3 md:grid-cols-5">
          <label className="block space-y-1 text-xs font-medium">
            <span>Pesquisar</span>
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Protocolo, assunto ou conta"
            />
          </label>
          <label className="block space-y-1 text-xs font-medium">
            <span>Status</span>
            <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">Todos</option>
              <option value="OPEN">Aberto</option>
              <option value="IN_PROGRESS">Em atendimento</option>
              <option value="WAITING_USER">Aguardando usuário</option>
              <option value="RESOLVED">Resolvido</option>
              <option value="CLOSED">Encerrado</option>
            </Select>
          </label>
          <label className="block space-y-1 text-xs font-medium">
            <span>Categoria</span>
            <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
              <option value="">Todas</option>
              <option value="ACCESS_ISSUE">Problemas de acesso</option>
              <option value="MY_ACCOUNT">Minha conta</option>
              <option value="SECURITY">Segurança</option>
              <option value="TECHNICAL_ERROR">Erro técnico</option>
              <option value="PRIVACY">Privacidade</option>
              <option value="SUGGESTIONS">Sugestões</option>
              <option value="OTHER">Outros</option>
            </Select>
          </label>
          <label className="block space-y-1 text-xs font-medium">
            <span>Prioridade</span>
            <Select value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }}>
              <option value="">Todas</option>
              <option value="LOW">Baixa</option>
              <option value="MEDIUM">Média</option>
              <option value="HIGH">Alta</option>
              <option value="URGENT">Urgente</option>
            </Select>
          </label>
          <label className="block space-y-1 text-xs font-medium">
            <span>Responsável</span>
            <Select value={assignedTo} onChange={(e) => { setAssignedTo(e.target.value); setPage(1); }}>
              <option value="">Todos</option>
              <option value="UNASSIGNED">Não atribuídos</option>
              {(queue?.operators ?? []).map((op) => (
                <option key={op.id} value={op.id}>{op.display_name}</option>
              ))}
            </Select>
          </label>
        </div>

        <DataTable<AdminTicketRow>
          loading={loading}
          rows={queue?.items ?? []}
          emptyText="Nenhum chamado encontrado para os filtros aplicados."
          page={page}
          pageSize={queue?.pageSize ?? 12}
          total={queue?.total ?? 0}
          onPageChange={setPage}
          rowKey={(r) => r.id}
          columns={[
            {
              key: "protocol",
              header: "Protocolo",
              render: (r) => <span className="font-mono text-xs font-semibold">{r.protocol_code}</span>,
            },
            {
              key: "subject",
              header: "Assunto",
              render: (r) => (
                <div>
                  <p className="font-medium">{r.subject}</p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {r.user_display_name} ({r.user_email_masked})
                  </p>
                </div>
              ),
            },
            { key: "status", header: "Status", render: (r) => <Badge tone={r.status === "RESOLVED" ? "success" : "info"}>{r.status}</Badge> },
            { key: "priority", header: "Prioridade", render: (r) => <span className="text-xs">{r.priority}</span> },
            { key: "assignee", header: "Responsável", render: (r) => <span className="text-xs">{r.assignee_name ?? "Não atribuído"}</span> },
            {
              key: "actions",
              header: "Ações",
              render: (r) => (
                <Button
                  variant={selectedId === r.id ? "primary" : "secondary"}
                  onClick={() => setSelectedId(r.id)}
                >
                  {selectedId === r.id ? "Selecionado" : "Atender"}
                </Button>
              ),
            },
          ]}
        />
      </SectionPanel>

      {activeDetail ? (
        <AdminTicketDetailPanel
          key={activeDetail.ticket.id}
          detail={activeDetail}
          operators={queue?.operators ?? []}
          onReload={async () => {
            await loadQueue();
            await loadDetail(activeDetail.ticket.id);
          }}
        />
      ) : null}
    </div>
  );
}

export default function BackofficeSupportPage() {
  return (
    <AppShell title="Suporte & Chamados">
      {() => <SupportConsoleContent />}
    </AppShell>
  );
}
