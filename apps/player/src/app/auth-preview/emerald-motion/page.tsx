import { EmeraldMotionScene } from "@/components/auth-18c/EmeraldMotionScene";
import type { AuthPanelTab } from "@/components/auth-18c/types";

export default async function EmeraldMotionPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; mode?: string }>;
}) {
  const sp = await searchParams;
  const initialMode: AuthPanelTab =
    sp.mode === "register" ? "register" : sp.mode === "recover" ? "recover" : "login";

  return <EmeraldMotionScene initialReason={sp.reason ?? null} initialMode={initialMode} />;
}
