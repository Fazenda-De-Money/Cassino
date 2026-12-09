"use client";

import { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, Button, Input, SectionPanel, Select, Textarea } from "@/components/ui/primitives";
import { BRAND } from "@/config/brand";
import {
  INITIAL_CMS_PREVIEW_MODULES,
  type CmsPreviewModuleId,
  type CmsPreviewModuleItem,
} from "@/lib/preview/content-fixtures";

export default function AdminContentReadonlyPage() {
  const [modules, setModules] = useState<CmsPreviewModuleItem[]>(() => [...INITIAL_CMS_PREVIEW_MODULES]);
  const [selectedId, setSelectedId] = useState<CmsPreviewModuleId>("banners");

  const active = modules.find((m) => m.id === selectedId) ?? modules[0]!;

  function updateActive(patch: Partial<CmsPreviewModuleItem>) {
    setModules((prev) => prev.map((m) => (m.id === active.id ? { ...m, ...patch } : m)));
  }

  return (
    <AppShell title="Conteúdo & CMS (Preview Local Isolado)">
      {() => (
        <div className="space-y-6">
          <AlertBanner
            kind="warning"
            title="PREVIEW LOCAL ISOLADO — NÃO PERSISTIDO NO BANCO"
            detail="Alterações feitas neste simulador afetam apenas a sessão atual do navegador. Publicação remota e campanhas com dinheiro real permanecem desabilitadas (REMOTE_PUBLICATION_ALLOWED = FALSE)."
          />

          <SectionPanel
            title="Módulos Editoriais em Pré-visualização (8 Blocos)"
            subtitle="Selecione um módulo para simular texto, estágio e ordenação sem envio ao backend."
            action={
              <div className="flex items-center gap-2">
                <Badge tone="info">PREVIEW_LOCAL_FIXTURE</Badge>
                <Button
                  variant="secondary"
                  onClick={() => setModules([...INITIAL_CMS_PREVIEW_MODULES])}
                >
                  Restaurar fixture padrão
                </Button>
              </div>
            }
          >
            <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Módulos CMS em preview">
              {modules.map((mod) => (
                <Button
                  key={mod.id}
                  type="button"
                  role="tab"
                  aria-selected={mod.id === active.id}
                  variant={mod.id === active.id ? "primary" : "secondary"}
                  onClick={() => setSelectedId(mod.id)}
                >
                  {mod.label}
                </Button>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Editor Local (Sessão do Navegador)</h3>
                  <Badge tone="neutral">{active.surface}</Badge>
                </div>
                <div>
                  <label htmlFor="cms-headline" className="mb-1 block text-xs font-medium">
                    Título do bloco
                  </label>
                  <Input
                    id="cms-headline"
                    value={active.headline}
                    onChange={(e) => updateActive({ headline: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="cms-body" className="mb-1 block text-xs font-medium">
                    Texto exibido na pré-visualização
                  </label>
                  <Textarea
                    id="cms-body"
                    rows={3}
                    value={active.body}
                    onChange={(e) => updateActive({ body: e.target.value })}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cms-stage" className="mb-1 block text-xs font-medium">
                      Estágio simulado
                    </label>
                    <Select
                      id="cms-stage"
                      value={active.workflowStage}
                      onChange={(e) => updateActive({ workflowStage: e.target.value as "rascunho" | "revisao" })}
                    >
                      <option value="rascunho">RASCUNHO</option>
                      <option value="revisao">REVISÃO</option>
                    </Select>
                  </div>
                  <div>
                    <label htmlFor="cms-sched" className="mb-1 block text-xs font-medium">
                      Janela de agendamento (simulada)
                    </label>
                    <Input
                      id="cms-sched"
                      value={active.scheduleWindow}
                      onChange={(e) => updateActive({ scheduleWindow: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div
                aria-label="Pré-visualização visual do módulo selecionado"
                className="flex flex-col justify-between rounded-xl border p-5"
                style={{
                  borderColor: active.accentHex,
                  background: "linear-gradient(145deg, #0b1411 0%, #12281f 100%)",
                  color: "#f5f7f4",
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#d9b56a]">
                      <img src={BRAND.assets.symbol} alt="" width={20} height={20} className="h-5 w-5" />
                      {BRAND.name} · Prévia
                    </span>
                    <Badge tone={active.workflowStage === "revisao" ? "success" : "warning"}>
                      {`${active.workflowStage.toUpperCase()} · NÃO PUBLICADO`}
                    </Badge>
                  </div>
                  <h4 className="text-lg font-bold" style={{ color: active.accentHex }}>
                    {active.headline}
                  </h4>
                  <p className="text-sm text-[#c7d7ce]">{active.body}</p>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-[#9cb4a8]">
                  <span>Tag: {active.primaryTag}</span>
                  <span>Ordem #{active.sortOrder} · {active.scheduleWindow}</span>
                </div>
              </div>
            </div>
          </SectionPanel>

          <SectionPanel title="Inventário dos 8 Módulos (Somente Preview Local)">
            <DataTable
              rows={modules}
              rowKey={(r) => r.id}
              emptyText="Nenhum módulo configurado."
              columns={[
                { key: "label", header: "Módulo", render: (r) => <span className="font-medium">{r.label}</span> },
                { key: "surface", header: "Superfície", render: (r) => <span className="font-mono text-xs">{r.surface}</span> },
                { key: "stage", header: "Estágio", render: (r) => <Badge tone={r.workflowStage === "revisao" ? "success" : "warning"}>{r.workflowStage.toUpperCase()}</Badge> },
                { key: "sched", header: "Agendamento", render: (r) => <span className="text-xs">{r.scheduleWindow}</span> },
              ]}
            />
          </SectionPanel>
        </div>
      )}
    </AppShell>
  );
}
