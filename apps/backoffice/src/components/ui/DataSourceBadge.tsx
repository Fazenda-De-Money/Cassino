"use client";

import { Badge } from "@/components/ui/primitives";

export type DataSourceStatusKind =
  | "LIVE_FINANCIAL_CORE"
  | "SIMULATED_PAM_LOCAL"
  | "HYBRID_PAM_PLUS_FINANCIAL_CORE"
  | "CONNECTED"
  | "DEGRADED"
  | "DISCONNECTED"
  | "UNAVAILABLE"
  | "MISCONFIGURED";

const CONFIG: Record<
  DataSourceStatusKind,
  { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info" }
> = {
  LIVE_FINANCIAL_CORE: { label: "LIVE_FINANCIAL_CORE", tone: "success" },
  CONNECTED: { label: "CONNECTED", tone: "success" },
  SIMULATED_PAM_LOCAL: { label: "SIMULATED_PAM_LOCAL", tone: "info" },
  HYBRID_PAM_PLUS_FINANCIAL_CORE: { label: "Híbrido (PAM + Core)", tone: "info" },
  DEGRADED: { label: "DEGRADED", tone: "warning" },
  DISCONNECTED: { label: "DISCONNECTED", tone: "warning" },
  UNAVAILABLE: { label: "UNAVAILABLE", tone: "danger" },
  MISCONFIGURED: { label: "MISCONFIGURED", tone: "danger" },
};

export function DataSourceBadge({ kind }: { kind: DataSourceStatusKind }) {
  const item = CONFIG[kind] ?? { label: kind, tone: "neutral" as const };
  return <Badge tone={item.tone}>{item.label}</Badge>;
}
