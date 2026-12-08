"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { NotificationsSection } from "@/components/account/NotificationsSection";

export default function AccountNotificationsPage() {
  return (
    <AccountLayoutShell
      activeSection="notifications"
      title="Central de Notificações"
      subtitle="Acompanhe alertas de segurança, eventos da conta e avisos do ambiente."
    >
      <NotificationsSection />
    </AccountLayoutShell>
  );
}
