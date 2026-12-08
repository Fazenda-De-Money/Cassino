"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { ResponsibleUseSection } from "@/components/account/ResponsibleUseSection";

export default function AccountResponsibleUsePage() {
  return (
    <AccountLayoutShell
      activeSection="responsible-use"
      title="Uso Responsável"
      subtitle="Limitação de tempo, pausas voluntárias, autoexclusão e encerramento de conta."
    >
      <ResponsibleUseSection nextPath="/account/responsible-use" />
    </AccountLayoutShell>
  );
}
