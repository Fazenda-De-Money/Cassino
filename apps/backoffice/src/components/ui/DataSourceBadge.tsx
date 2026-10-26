"use client";

import { Badge } from "@/components/ui/primitives";

export type DataSourceStatusKind =
  | "LIVE_FINANCIAL_CORE"
  | "SIMULATED_PAM_LOCAL"
  | "HYBRID_PAM_PLUS_FINANCIAL_CORE"
  | "ONLINE"
  | "OFFLINE"
  | "CONNECTED"
  | "DEGRADED"
  | "NOT_CONFIGURED"
  | "DISCONNECTED"
  | "UNAVAILABLE"
  | "MISCONFIGURED"
  | "HS256_JWT"
  | "API_KEY_FALLBACK";

const CONFIG: Record<
  DataSourceStatusKind,
  { label: string; tone: "neutral" | "success" | "warning" | "danger" | "info" }
> = {
  LIVE_FINANCIAL_CORE: { label: "LIVE_FINANCIAL_CORE", tone: "success" },
  ONLINE: { label: "ONLINE", tone: "success" },
  CONNECTED: { label: "CONNECTED", tone: "success" },
  HS256_JWT: { label: "HS256_JWT", tone: "success" },
  SIMULATED_PAM_LOCAL: { label: "SIMULATED_PAM_LOCAL", tone: "info" },
  HYBRID_PAM_PLUS_FINANCIAL_CORE: { label: "Híbrido (PAM + Core)", tone: "info" },
  API_KEY_FALLBACK: { label: "API_KEY_FALLBACK", tone: "warning" },
  DEGRADED: { label: "DEGRADED", tone: "warning" },
  OFFLINE: { label: "OFFLINE", tone: "warning" },
  DISCONNECTED: { label: "DISCONNECTED", tone: "warning" },
  NOT_CONFIGURED: { label: "NOT_CONFIGURED", tone: "neutral" },
  UNAVAILABLE: { label: "UNAVAILABLE", tone: "danger" },
  MISCONFIGURED: { label: "MISCONFIGURED", tone: "danger" },
};

export function DataSourceBadge({ kind }: { kind: DataSourceStatusKind }) {
  const item = CONFIG[kind] ?? { label: kind, tone: "neutral" as const };
  return <Badge tone={item.tone}>{item.label}</Badge>;
}
