"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { AccountOverviewView } from "@/components/account/AccountOverviewView";

export default function AccountPage() {
  return (
    <AccountLayoutShell
      activeSection="overview"
      title="Minha Conta"
      subtitle="Gerencie perfil, segurança, preferências, histórico e suporte na Esmeralda Bet."
    >
      <AccountOverviewView />
    </AccountLayoutShell>
  );
}
