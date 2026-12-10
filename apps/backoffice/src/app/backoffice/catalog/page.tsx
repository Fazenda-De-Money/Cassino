"use client";

import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, SectionPanel } from "@/components/ui/primitives";

type CatalogGovernanceStatus =
  | "AVAILABLE_DEMO"
  | "INCOMPLETE"
  | "SECURITY_BLOCKED"
  | "LICENSE_BLOCKED"
  | "DISABLED";

interface ClassifiedCatalogItem {
  slug: string;
  name: string;
  route: string;
  engine: string;
  status: CatalogGovernanceStatus;
  secondaryStatus?: CatalogGovernanceStatus;
  governanceNote: string;
}

const STATUS_TONE: Record<CatalogGovernanceStatus, "success" | "warning" | "danger" | "neutral"> = {
  AVAILABLE_DEMO: "success",
  INCOMPLETE: "warning",
  SECURITY_BLOCKED: "danger",
  LICENSE_BLOCKED: "danger",
  DISABLED: "neutral",
};

const CLASSIFIED_CATALOG: ClassifiedCatalogItem[] = [
  {
    slug: "touro-obsidiana",
    name: "Touro Obsidiana",
    route: "/demos/obsidian-bull",
    engine: "Pixi / EventBook v1",
    status: "AVAILABLE_DEMO",
    governanceNote: "Demonstração oficial autorizada (FCRED).",
  },
  {
    slug: "tigre-imperial",
    name: "Tigre Imperial",
    route: "/demos/imperial-tiger",
    engine: "Pixi / EventBook v1",
    status: "AVAILABLE_DEMO",
    governanceNote: "Demonstração oficial autorizada (FCRED).",
  },
  {
    slug: "lebre-de-jade",
    name: "Lebre de Jade",
    route: "/demos/jade-hare",
    engine: "Pixi / SVG 3-4-3",
    status: "AVAILABLE_DEMO",
    governanceNote: "Demonstração autorizada; retorno canônico unificado.",
  },
  {
    slug: "guardiao-lynx",
    name: "Guardião Lynx",
    route: "/demos/guardian-lynx",
    engine: "Pixi / SVG 3-4-3",
    status: "AVAILABLE_DEMO",
    governanceNote: "Demonstração autorizada; retorno canônico unificado.",
  },
  {
    slug: "coelho-lunar",
    name: "Coelho Lunar 3-4-3",
    route: "/demos/lunar-rabbit",
    engine: "Pixi / EventBook v1",
    status: "AVAILABLE_DEMO",
    governanceNote: "Demonstração oficial autorizada (FCRED).",
  },
  {
    slug: "aviador-esmeralda",
    name: "Aviador Esmeralda",
    route: "/jogos/aviador-esmeralda",
    engine: "Crash BFF + Game Engine",
    status: "AVAILABLE_DEMO",
    governanceNote: "Somente créditos virtuais FCRED quando serviços internos estiverem ativos.",
  },
  {
    slug: "coinflip",
    name: "Cara ou Coroa",
    route: "/simulation/coinflip",
    engine: "PCG64 Offline Sim",
    status: "AVAILABLE_DEMO",
    governanceNote: "CATALOG_V1 congelado (RTP teórico fixo 98.00%).",
  },
  {
    slug: "dice",
    name: "Dado D6",
    route: "/simulation/dice",
    engine: "PCG64 Offline Sim",
    status: "AVAILABLE_DEMO",
    governanceNote: "CATALOG_V1 congelado (RTP teórico fixo 96.00%).",
  },
  {
    slug: "roulette_eu",
    name: "Roleta Europeia",
    route: "/simulation/roulette_eu",
    engine: "PCG64 Offline Sim",
    status: "AVAILABLE_DEMO",
    governanceNote: "CATALOG_V1 congelado (RTP teórico fixo 97.30%).",
  },
  {
    slug: "slots_3x1",
    name: "Cilindros 3×1",
    route: "/simulation/slots_3x1",
    engine: "PCG64 Offline Sim",
    status: "AVAILABLE_DEMO",
    governanceNote: "CATALOG_V1 congelado (RTP teórico fixo 95.82%).",
  },
  {
    slug: "plinko",
    name: "Pirâmide Plinko",
    route: "/simulation/plinko",
    engine: "PCG64 Offline Sim",
    status: "AVAILABLE_DEMO",
    governanceNote: "CATALOG_V1 congelado em homologação.",
  },
  {
    slug: "limbo",
    name: "Multiplicador Alvo",
    route: "/simulation/limbo",
    engine: "PCG64 Offline Sim",
    status: "AVAILABLE_DEMO",
    governanceNote: "CATALOG_V1 congelado em homologação.",
  },
  {
    slug: "mines",
    name: "Mines Esmeralda",
    route: "/demos/mines",
    engine: "Demo Visual Local",
    status: "AVAILABLE_DEMO",
    governanceNote: "Experiência demonstrativa local FCRED.",
  },
  {
    slug: "wheel",
    name: "Roda Esmeralda",
    route: "/demos/wheel",
    engine: "Demo Visual Local",
    status: "AVAILABLE_DEMO",
    governanceNote: "Experiência demonstrativa local FCRED.",
  },
  {
    slug: "jackpot",
    name: "Anel Jackpot",
    route: "/demos/jackpot",
    engine: "Demo Visual Local",
    status: "AVAILABLE_DEMO",
    governanceNote: "Experiência demonstrativa local FCRED.",
  },
  {
    slug: "arcade-plinko",
    name: "Plinko (Arcade H5)",
    route: "/jogos/arcade/plinko",
    engine: "Bundle Externo (AnsonH/plinko-game)",
    status: "LICENSE_BLOCKED",
    governanceNote: "Removido do catálogo ativo: pacote de terceiros sem licença validada (0 iframes 404).",
  },
  {
    slug: "arcade-lines",
    name: "Lines (Arcade H5)",
    route: "/jogos/arcade/lines",
    engine: "Bundle Externo (engineio/web-sdk)",
    status: "LICENSE_BLOCKED",
    governanceNote: "Removido do catálogo ativo: pacote de terceiros sem licença validada (0 iframes 404).",
  },
  {
    slug: "arcade-ways",
    name: "Ways (Arcade H5)",
    route: "/jogos/arcade/ways",
    engine: "Bundle Externo (engineio/web-sdk)",
    status: "LICENSE_BLOCKED",
    governanceNote: "Removido do catálogo ativo: pacote de terceiros sem licença validada (0 iframes 404).",
  },
  {
    slug: "arcade-cluster",
    name: "Cluster (Arcade H5)",
    route: "/jogos/arcade/cluster",
    engine: "Bundle Externo (engineio/web-sdk)",
    status: "LICENSE_BLOCKED",
    governanceNote: "Removido do catálogo ativo: pacote de terceiros sem licença validada (0 iframes 404).",
  },
  {
    slug: "arcade-scatter",
    name: "Scatter Pays (Arcade H5)",
    route: "/jogos/arcade/scatter",
    engine: "Bundle Externo (engineio/web-sdk)",
    status: "LICENSE_BLOCKED",
    governanceNote: "Removido do catálogo ativo: pacote de terceiros sem licença validada (0 iframes 404).",
  },
  {
    slug: "arcade-parol-nights",
    name: "Parol Nights (Arcade H5)",
    route: "/jogos/arcade/parol-nights",
    engine: "Bundle Externo (minterwelon-dev/Parol-Nights)",
    status: "LICENSE_BLOCKED",
    governanceNote: "Removido do catálogo ativo: pacote de terceiros sem licença validada (0 iframes 404).",
  },
  {
    slug: "crash",
    name: "Trajetória Crash",
    route: "/demos/crash",
    engine: "Quarentenado (Isolado 410)",
    status: "SECURITY_BLOCKED",
    governanceNote: "Bloqueado por quarentena de segurança (AUDIT-A-CRIT-008); removido do catálogo ativo.",
  },
  {
    slug: "pgsoft-h5",
    name: "Bundles PGSoft H5 (10 títulos legado)",
    route: "/jogos/pg",
    engine: "Runtime Quarentenado",
    status: "SECURITY_BLOCKED",
    secondaryStatus: "LICENSE_BLOCKED",
    governanceNote: "Bloqueado por quarentena de segurança (/api/pg/launch = 410) e pendência de licença.",
  },
];

export default function AdminCatalogReadonlyPage() {
  return (
    <AppShell title="Catálogo & Governança de Jogos (Somente Leitura)">
      {() => (
        <div className="space-y-6">
          <AlertBanner
            kind="warning"
            title="Catálogo Congelado — Sem Alteração de RTP ou Margens"
            detail="Customização de RTP, ajuste secreto de probabilidades, adição de jogos comerciais ou operações financeiras estão bloqueados nesta homologação (REAL_MONEY_ENABLED = FALSE)."
          />

          <SectionPanel
            title="Inventário Classificado da Plataforma (Somente Leitura)"
            subtitle="Visão administrativa completa sem controles mutáveis sobre probabilidades ou execução remota."
            action={<Badge tone="info">READ_ONLY · GOVERNANÇA</Badge>}
          >
            <DataTable
              rows={CLASSIFIED_CATALOG}
              rowKey={(r) => r.slug}
              emptyText="Nenhum título registrado."
              columns={[
                { key: "slug", header: "Identificador", render: (r) => <span className="font-mono text-xs">{r.slug}</span> },
                { key: "name", header: "Título", render: (r) => <span className="font-medium">{r.name}</span> },
                { key: "route", header: "Rota", render: (r) => <span className="font-mono text-xs">{r.route}</span> },
                { key: "engine", header: "Engine", render: (r) => r.engine },
                {
                  key: "status",
                  header: "Classificação",
                  render: (r) => (
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
                      {r.secondaryStatus ? <Badge tone={STATUS_TONE[r.secondaryStatus]}>{r.secondaryStatus}</Badge> : null}
                    </div>
                  ),
                },
                { key: "note", header: "Observação", render: (r) => <span className="text-xs text-[var(--muted-foreground)]">{r.governanceNote}</span> },
              ]}
            />
          </SectionPanel>

          <SectionPanel
            title="Requisitos Comerciais em Bloqueio Regulatório"
            subtitle="Funcionalidades financeiras e promocionais suspensas até parecer jurídico formal."
            action={<Badge tone="danger">BLOCKED_LEGAL_REVIEW</Badge>}
          >
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">Programa de Indicações / Bônus de R$ 10 condicionado a depósito</p>
                <Badge tone="danger">BLOCKED_LEGAL_REVIEW</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                Requisito registrado apenas para rastreabilidade de governança. Nenhuma recompensa financeira, código de
                resgate ou campanha de incentivo vinculada a depósito foi implementada (REAL_MONEY_ENABLED = FALSE).
              </p>
            </div>
          </SectionPanel>
        </div>
      )}
    </AppShell>
  );
}
