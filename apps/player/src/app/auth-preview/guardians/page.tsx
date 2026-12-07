import { GuardiansScene } from "@/components/auth-18c/GuardiansScene";
import type { AuthPanelTab } from "@/components/auth-18c/types";

export default async function GuardiansPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; mode?: string }>;
}) {
  const sp = await searchParams;
  const initialMode: AuthPanelTab =
    sp.mode === "register" ? "register" : sp.mode === "recover" ? "recover" : "login";

  return <GuardiansScene initialReason={sp.reason ?? null} initialMode={initialMode} />;
}
