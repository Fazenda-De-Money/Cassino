"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { PrivacySection } from "@/components/account/PrivacySection";

export default function AccountPrivacyPage() {
  return (
    <AccountLayoutShell
      activeSection="privacy"
      title="Privacidade e Dados"
      subtitle="Gerencie consentimentos, comunicações e transparência sobre o tratamento de dados."
    >
      <PrivacySection nextPath="/account/privacy" />
    </AccountLayoutShell>
  );
}
