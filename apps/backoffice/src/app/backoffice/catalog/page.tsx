"use client";

import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, SectionPanel } from "@/components/ui/primitives";

interface FrozenCatalogModel {
  slug: string;
  name: string;
  category: string;
  theoreticalRtp: string;
  volatility: string;
  contractVersion: string;
  status: string;
}

const FROZEN_MODELS: FrozenCatalogModel[] = [
  {
    slug: "coinflip",
    name: "Cara ou Coroa",
    category: "Binário 50/50",
    theoreticalRtp: "98.00%",
    volatility: "Baixa",
    contractVersion: "CATALOG_V1",
    status: "FROZEN",
  },
  {
    slug: "dice",
    name: "Dado D6",
    category: "Uniforme Discreta",
    theoreticalRtp: "96.00%",
    volatility: "Média",
    contractVersion: "CATALOG_V1",
    status: "FROZEN",
  },
  {
    slug: "roulette_eu",
    name: "Roleta Europeia",
    category: "Mesa Cilíndrica",
    theoreticalRtp: "97.30%",
    volatility: "Média-Alta",
    contractVersion: "CATALOG_V1",
    status: "FROZEN",
  },
  {
    slug: "slots_3x1",
    name: "Cilindros 3×1",
    category: "Cilindros Simulados",
    theoreticalRtp: "95.82%",
    volatility: "Alta",
    contractVersion: "CATALOG_V1",
    status: "FROZEN",
  },
];

export default function AdminCatalogReadonlyPage() {
  return (
    <AppShell title="Catálogo de Modelos (Somente Leitura)">
      {() => (
        <>
          <AlertBanner
            kind="warning"
            title="Contrato CATALOG_V1 & Matemática Congelados"
            detail="Customização de RTP, ajuste de RNG ou adição de jogos comerciais estão bloqueados por política de isolamento administrativo (REAL_MONEY_ENABLED = FALSE)."
          />

          <SectionPanel
            title="Modelos Matemáticos Homologados (Somente Leitura)"
            subtitle="Visão administrativa sem ações mutáveis sobre parâmetros do Game Engine."
            action={<Badge tone="info">READ_ONLY · CATALOG_V1</Badge>}
          >
            <DataTable
              rows={FROZEN_MODELS}
              rowKey={(r) => r.slug}
              emptyText="Nenhum modelo homologado encontrado."
              columns={[
                { key: "slug", header: "Identificador", render: (r) => <span className="font-mono text-xs">{r.slug}</span> },
                { key: "name", header: "Modelo", render: (r) => <span className="font-medium">{r.name}</span> },
                { key: "category", header: "Classe", render: (r) => r.category },
                { key: "rtp", header: "RTP Teórico Fixo", render: (r) => <span className="font-mono">{r.theoreticalRtp}</span> },
                { key: "vol", header: "Volatilidade", render: (r) => r.volatility },
                {
                  key: "status",
                  header: "Governança",
                  render: (r) => <Badge tone="neutral">{`${r.contractVersion} · ${r.status}`}</Badge>,
                },
              ]}
            />
          </SectionPanel>
        </>
      )}
    </AppShell>
  );
}
