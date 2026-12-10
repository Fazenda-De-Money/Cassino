"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ContentEditor } from "@/components/cms/ContentEditor";
import { ContentHistory, type HistoryRow, type VersionRow } from "@/components/cms/ContentHistory";
import { STATUS_LABELS, TYPE_LABELS } from "@/components/cms/fields";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, Button, SectionPanel, Select } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import { capabilityPermission } from "@/lib/cms/capabilities";
import { CONTENT_TYPES, type ContentStatus, type ContentType } from "@/lib/cms/constants";
import type { AuthenticatedActor } from "@/lib/types";

interface ListRow {
  id: string;
  type: ContentType;
  status: ContentStatus;
  title: string;
  position: number;
  latestVersion: number;
  published_version: number | null;
  scheduleStart: string | null;
  updated_at: string;
}

interface Detail {
  item: { id: string; type: ContentType; status: ContentStatus; published_version: number | null; versions: (VersionRow & { description: string; position: number; payload: Record<string, unknown>; schedule_start: string | null; schedule_end: string | null })[] };
  history: HistoryRow[];
}

type Pending = { kind: "transition"; action: "reject" | "archive" } | { kind: "rollback"; version: number } | null;

function ContentManager({ actor }: { actor: AuthenticatedActor }) {
  const { pushToast } = useToast();
  const can = (cap: Parameters<typeof capabilityPermission>[0]) => actor.permissions.includes(capabilityPermission(cap));
  const canDraft = can("content.draft");
  const canReview = can("content.review");
  const canPublish = can("content.publish");
  const canArchive = can("content.archive");

  const [filter, setFilter] = useState<ContentType | "">("");
  const [rows, setRows] = useState<ListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [creating, setCreating] = useState<ContentType | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows((await apiFetch<{ items: ListRow[] }>(`/api/v1/admin/content/items${filter ? `?type=${filter}` : ""}`)).items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Falha ao carregar conteúdos.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  const loadDetail = useCallback(async (id: string) => {
    setDetail(await apiFetch<Detail>(`/api/v1/admin/content/items/${id}`));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void loadList(), 0);
    return () => clearTimeout(t);
  }, [loadList]);

  useEffect(() => {
    if (!selected) return;
    const t = setTimeout(() => void loadDetail(selected).catch(() => setDetail(null)), 0);
    return () => clearTimeout(t);
  }, [selected, loadDetail]);

  async function transition(action: "submit" | "approve" | "publish" | "reject" | "archive", reason?: string) {
    if (!selected) return;
    try {
      const res = await apiFetch<{ playerNotified: boolean | null }>(`/api/v1/admin/content/items/${selected}/transition`, { method: "POST", body: JSON.stringify({ action, reason }) });
      const note = res.playerNotified === false ? " (cache do Player expira em até 60 s)" : "";
      pushToast({ kind: "success", title: `Ação "${action}" registrada${note}` });
      await Promise.all([loadDetail(selected), loadList()]);
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Falha na transição." });
    }
  }

  async function rollback(version: number, reason: string) {
    if (!selected) return;
    try {
      await apiFetch(`/api/v1/admin/content/items/${selected}/rollback`, { method: "POST", body: JSON.stringify({ toVersion: version, reason }) });
      pushToast({ kind: "success", title: `Nova versão criada a partir da v${version}; envie para revisão.` });
      await Promise.all([loadDetail(selected), loadList()]);
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Falha no rollback." });
    }
  }

  const head = detail?.item.versions[0];
  const open = detail?.item.versions.find((v) => ["DRAFT", "PENDING_REVIEW", "APPROVED"].includes(v.status));
  const mine = open && (open.author_id === actor.id || open.updated_by === actor.id);

  return (
    <div className="space-y-6">
      <AlertBanner
        kind="info"
        title="CMS persistente do ambiente demonstrativo local"
        detail="Conteúdo salvo no PAM com versões e auditoria encadeada. O Player só exibe versões PUBLICADAS, aprovadas por um 2º operador. Proibido conteúdo de bônus, depósitos ou incentivo a apostas."
      />

      <SectionPanel
        title="Conteúdos"
        subtitle="Banners, avisos, ajuda, rodapé, institucional, categorias, capas e identidade"
        action={canDraft ? (
          <div className="flex gap-2">
            <Select aria-label="Tipo do novo conteúdo" value={creating ?? ""} onChange={(e) => { setSelected(null); setDetail(null); setCreating((e.target.value || null) as ContentType | null); }}>
              <option value="">+ Novo conteúdo…</option>
              {CONTENT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
            </Select>
          </div>
        ) : <Badge>Somente leitura</Badge>}
      >
        <div className="mb-3 max-w-xs">
          <Select aria-label="Filtrar por tipo" value={filter} onChange={(e) => setFilter(e.target.value as ContentType | "")}>
            <option value="">Todos os tipos</option>
            {CONTENT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
          </Select>
        </div>
        <DataTable
          loading={loading}
          error={error}
          rows={rows}
          rowKey={(r) => r.id}
          emptyText="Nenhum conteúdo cadastrado ainda."
          columns={[
            { key: "t", header: "Título", render: (r) => <button type="button" className="text-left font-medium underline-offset-2 hover:underline" onClick={() => { setCreating(null); setSelected(r.id); }}>{r.title}</button> },
            { key: "ty", header: "Tipo", render: (r) => TYPE_LABELS[r.type] },
            { key: "s", header: "Status", render: (r) => <Badge tone={STATUS_LABELS[r.status].tone}>{STATUS_LABELS[r.status].label}</Badge> },
            { key: "v", header: "Versão", render: (r) => <span className="font-mono text-xs">v{r.latestVersion}{r.published_version ? ` · no ar v${r.published_version}` : ""}</span> },
            { key: "p", header: "Posição", render: (r) => r.position },
            { key: "u", header: "Atualizado", render: (r) => <span className="text-xs">{new Date(r.updated_at).toLocaleString("pt-BR")}</span> },
          ]}
        />
      </SectionPanel>

      {creating ? (
        <SectionPanel title={`Novo: ${TYPE_LABELS[creating]}`}>
          <ContentEditor key={creating} itemId={null} initialType={creating} version={null} readOnly={!canDraft} onCancel={() => setCreating(null)} onSaved={(id) => { setCreating(null); setSelected(id); void loadList(); }} />
        </SectionPanel>
      ) : null}

      {detail && head ? (
        <SectionPanel
          title={`${head.title} · ${TYPE_LABELS[detail.item.type]}`}
          subtitle={`Status: ${STATUS_LABELS[detail.item.status].label}${detail.item.published_version ? ` · publicada v${detail.item.published_version}` : ""}`}
          action={
            <div className="flex flex-wrap gap-2">
              {open?.status === "DRAFT" && canDraft ? <Button onClick={() => void transition("submit")}>Enviar para revisão</Button> : null}
              {open?.status === "PENDING_REVIEW" && canReview ? (
                <>
                  <Button disabled={!!mine} title={mine ? "Autor não revisa a própria versão" : undefined} onClick={() => void transition("approve")}>Aprovar</Button>
                  <Button variant="secondary" disabled={!!mine} onClick={() => setPending({ kind: "transition", action: "reject" })}>Rejeitar</Button>
                </>
              ) : null}
              {open?.status === "APPROVED" && canPublish ? <Button disabled={!!mine} onClick={() => void transition("publish")}>Publicar localmente</Button> : null}
              {detail.item.published_version && canArchive ? <Button variant="danger" onClick={() => setPending({ kind: "transition", action: "archive" })}>Desativar / arquivar</Button> : null}
            </div>
          }
        >
          <div className="space-y-6">
            <ContentEditor
              key={`${detail.item.id}-${head.version}-${head.status}-${open?.status ?? ""}`}
              itemId={detail.item.id}
              initialType={detail.item.type}
              version={head}
              readOnly={!canDraft || (!!open && open.status !== "DRAFT")}
              onCancel={() => { setSelected(null); setDetail(null); }}
              onSaved={(id) => { void loadDetail(id); void loadList(); }}
            />
            <ContentHistory itemId={detail.item.id} versions={detail.item.versions} history={detail.history} canRollback={canDraft && !open} onRollback={(v) => setPending({ kind: "rollback", version: v })} />
          </div>
        </SectionPanel>
      ) : null}

      <ConfirmActionModal
        open={pending !== null}
        title={pending?.kind === "rollback" ? `Restaurar conteúdo da v${pending.version}` : pending?.action === "archive" ? "Desativar e arquivar conteúdo" : "Rejeitar versão"}
        description={pending?.kind === "rollback" ? "Cria uma nova versão em rascunho com o conteúdo escolhido; ela passa de novo por revisão. Nada é apagado." : "A justificativa fica registrada na trilha de auditoria."}
        danger={pending?.kind === "transition" && pending.action === "archive"}
        onCancel={() => setPending(null)}
        onConfirm={async (reason) => {
          const p = pending;
          setPending(null);
          if (p?.kind === "rollback") await rollback(p.version, reason);
          else if (p) await transition(p.action, reason);
        }}
      />
    </div>
  );
}

export default function BackofficeContentPage() {
  return <AppShell mode="backoffice" title="Conteúdo institucional (CMS)">{(actor) => <ContentManager actor={actor} />}</AppShell>;
}
