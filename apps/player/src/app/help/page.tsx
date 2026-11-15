import Link from "next/link";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { ServicesHealthPanel } from "@/components/layout/ServicesHealthPanel";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";

const TOPOLOGY = [
  { service: "Back-Office & PAM (Terminal 3)", port: "127.0.0.1:3000", role: "Identidade, sessões, MFA, limites, privacidade e BFF admin" },
  { service: "Player Frontend (Terminal 3)", port: "127.0.0.1:3002", role: "Interface experimental de catálogo, simulação, carteira e conta" },
  { service: "Financial Core (Terminal 1)", port: "127.0.0.1:8080", role: "Ledger FCRED autoritativo via HS256 server-side" },
  { service: "Game Engine & RNG (Terminal 2)", port: "127.0.0.1:8081", role: "Metadados versionados, CSPRNG e verificação commit-reveal" },
  { service: "Payment Simulator (Terminal 4)", port: "127.0.0.1:8082", role: "Simulador sintético de fluxos e risco sem moeda real" },
];

export default function HelpPage() {
  return (
    <PlayerShell
      title="Ajuda, Glossário e Transparência"
      subtitle="Documentação operacional do ambiente experimental CORE_ZERO em loopback local."
    >
      <div className="space-y-6">
        <Card>
          <CardHeader
            title="O que são créditos FCRED?"
            action={<ConnectivityBadge status="THEORETICAL" label="Não monetário" />}
          />
          <p className="max-w-[68ch] text-sm text-[var(--muted-foreground)]">
            FCRED é uma unidade sintética de laboratório registrada em unidades menores inteiras (100 minor units = 1,00 FCRED).
            Ela não possui valor monetário, não aceita depósitos reais e não pode ser convertida nem sacada.
          </p>
        </Card>

        <section id="servicos" aria-labelledby="topology-heading" className="border-t border-[var(--border)] pt-6 space-y-4">
          <h2 id="topology-heading" className="text-lg font-semibold text-[var(--foreground)]">
            Topologia Local das 5 Portas (127.0.0.1)
          </h2>
          <ServicesHealthPanel />
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {TOPOLOGY.map((item) => (
              <Card key={item.port}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">{item.service}</h3>
                  <span className="font-mono text-xs text-[var(--primary)]">{item.port}</span>
                </div>
                <p className="mt-2 text-xs text-[var(--muted-foreground)]">{item.role}</p>
              </Card>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/catalog"
            className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)]"
          >
            Explorar Catálogo
          </Link>
          <Link
            href="/simulation"
            className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)]"
          >
            Abrir Simulation Studio
          </Link>
        </div>
      </div>
    </PlayerShell>
  );
}
