"use client";

import { useParams } from "next/navigation";
import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { SupportTicketDetail } from "@/components/account/SupportTicketDetail";

export default function SupportTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const ticketId = typeof params?.id === "string" ? params.id : "";

  return (
    <AccountLayoutShell
      activeSection="support"
      title="Detalhes do Chamado"
      subtitle="Acompanhe mensagens, anexos e alterações de status em tempo real."
    >
      <SupportTicketDetail ticketId={ticketId} />
    </AccountLayoutShell>
  );
}
