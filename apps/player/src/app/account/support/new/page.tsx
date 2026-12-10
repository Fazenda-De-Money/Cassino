"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { SupportNewTicketForm } from "@/components/account/SupportNewTicketForm";

export default function SupportNewTicketPage() {
  return (
    <AccountLayoutShell
      activeSection="support"
      title="Abrir Chamado de Suporte"
      subtitle="Envie uma solicitação vinculada à sua conta para análise da equipe."
    >
      <SupportNewTicketForm />
    </AccountLayoutShell>
  );
}
