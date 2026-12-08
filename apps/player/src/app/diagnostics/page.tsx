"use client";

import Link from "next/link";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { ServicesHealthPanel } from "@/components/layout/ServicesHealthPanel";
import { Card, CardHeader } from "@/components/ui/Card";

export default function DiagnosticsPage() {
  return (
    <PlayerShell
      title="Diagnóstico Técnico Restrito"
      subtitle="Área interna de verificação operacional para homologação CORE_ZERO."
      showFooter
    >
      <div className="space-y-6">
        <Card>
          <CardHeader
            title="Telemetria de Homologação"
            subtitle="Informações técnicas separadas da experiência principal do jogador."
          />
          <ul className="space-y-2 text-sm text-[var(--muted-foreground)]">
            <li>Projeto interno: CORE_ZERO · Superfície pública: Esmeralda Bet</li>
            <li>Créditos: FCRED demonstrativos (sem transações monetárias reais)</li>
            <li>Origem isolada: Player Portal (:3002) separado do Backoffice (:3000)</li>
          </ul>
          <div className="mt-4">
            <Link
              href="/account/support"
              className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
            >
              Voltar para Central de ajuda
            </Link>
          </div>
        </Card>

        <ServicesHealthPanel />
      </div>
    </PlayerShell>
  );
}
