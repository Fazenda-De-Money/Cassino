"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { HistorySection } from "@/components/account/HistorySection";

export default function AccountHistoryPage() {
  return (
    <AccountLayoutShell
      activeSection="history"
      title="Histórico da Conta"
      subtitle="Atividades recentes, sessões, histórico de acesso, alterações de segurança e registros FCRED."
    >
      <HistorySection nextPath="/account/history" />
    </AccountLayoutShell>
  );
}
