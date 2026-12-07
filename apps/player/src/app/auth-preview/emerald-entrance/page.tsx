import { EmeraldEntranceScene } from "@/components/auth-18c/EmeraldEntranceScene";
import type { AuthPanelTab } from "@/components/auth-18c/types";

export default async function EmeraldEntrancePreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; mode?: string }>;
}) {
  const sp = await searchParams;
  const initialMode: AuthPanelTab =
    sp.mode === "register" ? "register" : sp.mode === "recover" ? "recover" : "login";

  return <EmeraldEntranceScene initialReason={sp.reason ?? null} initialMode={initialMode} />;
}
