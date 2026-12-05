"use client";

import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, SectionPanel } from "@/components/ui/primitives";

interface EditorialBlockRow {
  id: string;
  title: string;
  surface: string;
  workflowStage: "rascunho" | "revisao";
  publicationState: string;
}

const EDITORIAL_BLOCKS: EditorialBlockRow[] = [
  {
    id: "home-hero-esmeralda",
    title: "Banner Principal Esmeralda Clássica",
    surface: "Player (player.localhost:3302)",
    workflowStage: "revisao",
    publicationState: "LOCKED_LOCAL",
  },
  {
    id: "fairness-disclosure-v1",
    title: "Aviso Técnico de Simulação & VCR/PTS",
    surface: "Player (/fairness)",
    workflowStage: "revisao",
    publicationState: "LOCKED_LOCAL",
  },
  {
    id: "responsible-gaming-notice",
    title: "Controles de Pausa Voluntária e Autoexclusão",
    surface: "Player (/controls)",
    workflowStage: "revisao",
    publicationState: "LOCKED_LOCAL",
  },
  {
    id: "admin-isolation-banner",
    title: "Banner de Segurança e Isolamento Operacional",
    surface: "Admin (admin.localhost:3310)",
    workflowStage: "rascunho",
    publicationState: "LOCKED_LOCAL",
  },
];

export default function AdminContentReadonlyPage() {
  return (
    <AppShell title="Conteúdo & Editorial (Somente Leitura)">
      {() => (
        <>
          <AlertBanner
            kind="info"
            title="Pipeline Editorial Somente Leitura (rascunho -> revisão)"
            detail="Consulta de ativos textuais do laboratório. Edição pública e publicação remota permanecem desabilitadas (REMOTE_PUBLICATION_ALLOWED = FALSE)."
          />

          <SectionPanel
            title="Blocos Editoriais do Laboratório"
            subtitle="Inventário sintético local para inspeção operacional."
            action={<Badge tone="info">READ_ONLY · EDITORIAL</Badge>}
          >
            <DataTable
              rows={EDITORIAL_BLOCKS}
              rowKey={(r) => r.id}
              emptyText="Nenhum bloco editorial disponível."
              columns={[
                { key: "id", header: "Chave", render: (r) => <span className="font-mono text-xs">{r.id}</span> },
                { key: "title", header: "Conteúdo", render: (r) => <span className="font-medium">{r.title}</span> },
                { key: "surface", header: "Superfície", render: (r) => r.surface },
                {
                  key: "stage",
                  header: "Estágio",
                  render: (r) => (
                    <Badge tone={r.workflowStage === "revisao" ? "success" : "warning"}>
                      {r.workflowStage.toUpperCase()}
                    </Badge>
                  ),
                },
                {
                  key: "pub",
                  header: "Publicação",
                  render: (r) => <Badge tone="neutral">{r.publicationState}</Badge>,
                },
              ]}
            />
          </SectionPanel>
        </>
      )}
    </AppShell>
  );
}
