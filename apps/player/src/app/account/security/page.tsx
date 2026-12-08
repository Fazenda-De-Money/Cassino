"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { SecuritySection } from "@/components/account/SecuritySection";

export default function AccountSecurityPage() {
  return (
    <AccountLayoutShell
      activeSection="security"
      title="Segurança da Conta"
      subtitle="Senha, autenticação em duas etapas, dispositivos autorizados e histórico de acesso."
    >
      <SecuritySection nextPath="/account/security" />
    </AccountLayoutShell>
  );
}
