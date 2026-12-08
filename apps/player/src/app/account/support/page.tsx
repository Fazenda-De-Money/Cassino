"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { SupportSection } from "@/components/account/SupportSection";

export default function AccountSupportPage() {
  return (
    <AccountLayoutShell
      activeSection="support"
      title="Central de Ajuda e Suporte"
      subtitle="Perguntas frequentes, acesso à conta, segurança e orientações de homologação."
    >
      <SupportSection />
    </AccountLayoutShell>
  );
}
