import Link from "next/link";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { ServicesHealthPanel } from "@/components/layout/ServicesHealthPanel";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";

const QUICK_AREAS = [
  {
    href: "/catalog",
    title: "Catálogo Experimental",
    badge: "THEORETICAL" as const,
    description:
      "Inspecione os 4 modelos oficiais (Dado D6, Cara ou Coroa, Roleta Europeia e Máquina 3x1) com paytable e versão matemática.",
    cta: "Abrir catálogo",
  },
  {
    href: "/simulation",
    title: "Simulation Studio",
    badge: "DOCUMENTED_FIXTURE" as const,
    description:
      "Analise distribuições de probabilidades, intervalos de confiança 95%, verificações auditáveis e POCs visuais sem RNG no cliente.",
    cta: "Abrir estúdio",
  },
  {
    href: "/wallet",
    title: "Carteira Experimental FCRED",
    badge: "LIVE_FINANCIAL_CORE" as const,
    description:
      "Consulte créditos virtuais FCRED e extrato paginado diretamente via camada server-side conectada ao PAM e Financial Core.",
    cta: "Consultar carteira",
  },
  {
    href: "/security",
    title: "Controles PAM e Segurança",
    badge: "LIVE_PAM" as const,
    description:
      "Gerencie sessões ativas, autenticação multifator TOTP, limites de utilização, privacidade e autoexclusão voluntária.",
    cta: "Gerenciar conta",
  },
];

export default function HomePage() {
  return (
    <PlayerShell
      title="Visão Experimental do Participante"
      subtitle="Laboratório local isolado para validação de transparência matemática, saldo virtual FCRED e governança PAM."
    >
      <div className="space-y-6">
        <AlertBanner
          kind="info"
          title="Ambiente estritamente experimental e não monetário"
          detail="Todas as contas são sintéticas, todos os saldos usam créditos virtuais fictícios FCRED sem valor financeiro e nenhum serviço está exposto fora de 127.0.0.1."
        />

        <section aria-labelledby="quick-areas-heading">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id="quick-areas-heading" className="text-lg font-semibold text-[var(--foreground)]">
              Módulos disponíveis neste frontend
            </h2>
            <ConnectivityBadge status="ONLINE" label="127.0.0.1:3002" />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {QUICK_AREAS.map((area) => (
              <Card key={area.href} className="flex flex-col justify-between">
                <div>
                  <CardHeader title={area.title} action={<ConnectivityBadge status={area.badge} />} />
                  <p className="max-w-[65ch] text-sm text-[var(--muted-foreground)]">{area.description}</p>
                </div>
                <div className="mt-5">
                  <Link
                    href={area.href}
                    className="inline-flex min-h-11 items-center rounded-md bg-[var(--muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] border border-[var(--border)] hover:bg-[var(--background)]"
                  >
                    {area.cta}
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>

        <section aria-labelledby="principles-heading" className="border-t border-[var(--border)] pt-6">
          <h2 id="principles-heading" className="text-lg font-semibold text-[var(--foreground)]">
            Garantias arquiteturais ativas
          </h2>
          <ul className="mt-3 grid gap-3 text-sm text-[var(--muted-foreground)] md:grid-cols-3">
            <li className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
              <strong className="block text-[var(--foreground)]">Fonte única de identidade</strong>
              <span>Autenticação e sessões operam exclusivamente via PAM em 127.0.0.1:3000 com cookies HttpOnly e CSRF.</span>
            </li>
            <li className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
              <strong className="block text-[var(--foreground)]">Sem matemática paralela no browser</strong>
              <span>O cliente nunca sorteia resultados nem altera probabilidades; o Game Engine permanece autoritativo.</span>
            </li>
            <li className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-4">
              <strong className="block text-[var(--foreground)]">Indisponibilidade explícita</strong>
              <span>Se o Financial Core ou Game Engine estiverem offline, a interface exibe estado real sem inventar zeros.</span>
            </li>
          </ul>
        </section>

        <ServicesHealthPanel />
      </div>
    </PlayerShell>
  );
}
