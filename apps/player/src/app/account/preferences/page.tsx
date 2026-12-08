"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { PreferencesSection } from "@/components/account/PreferencesSection";

export default function AccountPreferencesPage() {
  return (
    <AccountLayoutShell
      activeSection="preferences"
      title="Preferências"
      subtitle="Idioma, tema visual, áudio, música, qualidade gráfica e redução de movimento."
    >
      <PreferencesSection />
    </AccountLayoutShell>
  );
}
