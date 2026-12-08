"use client";

import { AccountLayoutShell } from "@/components/account/AccountLayoutShell";
import { ProfileSection } from "@/components/account/ProfileSection";

export default function AccountProfilePage() {
  return (
    <AccountLayoutShell
      activeSection="profile"
      title="Meu Perfil e Dados Pessoais"
      subtitle="Atualize nome de exibição, avatar, idioma e fuso horário da sua conta."
    >
      <ProfileSection nextPath="/account/profile" />
    </AccountLayoutShell>
  );
}
