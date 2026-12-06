import { AlertTriangle, CheckCircle2, CloudOff, Database, FileSpreadsheet, HelpCircle } from "lucide-react";
import { Badge, type BadgeTone } from "./Badge";

export type ConnectivityKind =
  | "ONLINE"
  | "CONNECTED"
  | "DEGRADED"
  | "OFFLINE"
  | "DISCONNECTED"
  | "UNAVAILABLE"
  | "NOT_CONFIGURED"
  | "MISCONFIGURED"
  | "LIVE_FINANCIAL_CORE"
  | "LIVE_GAME_ENGINE"
  | "LIVE_SIM_REPORT"
  | "LIVE_SERVICE"
  | "LIVE_PAM"
  | "LIVE_READ_ONLY"
  | "SYNTHETIC_FIXTURE"
  | "DOCUMENTED_FIXTURE"
  | "THEORETICAL"
  | "OBSERVED_LIVE"
  | "INVALID_RESPONSE";

const META: Record<ConnectivityKind, { label: string; tone: BadgeTone; kind: "ok" | "warn" | "off" | "doc" | "db" }> = {
  ONLINE: { label: "ONLINE", tone: "success", kind: "ok" },
  CONNECTED: { label: "CONECTADO", tone: "success", kind: "ok" },
  LIVE_FINANCIAL_CORE: { label: "LIVE_FINANCIAL_CORE", tone: "success", kind: "db" },
  LIVE_GAME_ENGINE: { label: "LIVE_GAME_ENGINE", tone: "success", kind: "ok" },
  LIVE_SIM_REPORT: { label: "LIVE_SIM_REPORT", tone: "success", kind: "ok" },
  LIVE_SERVICE: { label: "LIVE_SERVICE", tone: "success", kind: "ok" },
  LIVE_PAM: { label: "LIVE_PAM", tone: "success", kind: "ok" },
  LIVE_READ_ONLY: { label: "LIVE_READ_ONLY", tone: "success", kind: "ok" },
  SYNTHETIC_FIXTURE: { label: "SYNTHETIC_FIXTURE", tone: "warning", kind: "doc" },
  OBSERVED_LIVE: { label: "OBSERVED_LIVE", tone: "success", kind: "ok" },
  THEORETICAL: { label: "THEORETICAL", tone: "primary", kind: "doc" },
  DOCUMENTED_FIXTURE: { label: "DOCUMENTED_FIXTURE", tone: "warning", kind: "doc" },
  DEGRADED: { label: "DEGRADED", tone: "warning", kind: "warn" },
  NOT_CONFIGURED: { label: "NOT_CONFIGURED", tone: "warning", kind: "warn" },
  MISCONFIGURED: { label: "MISCONFIGURED", tone: "danger", kind: "warn" },
  OFFLINE: { label: "OFFLINE", tone: "danger", kind: "off" },
  DISCONNECTED: { label: "DISCONNECTED", tone: "danger", kind: "off" },
  UNAVAILABLE: { label: "UNAVAILABLE", tone: "danger", kind: "off" },
  INVALID_RESPONSE: { label: "INVALID_RESPONSE", tone: "danger", kind: "warn" },
};

function StatusIcon({ kind }: { kind: "ok" | "warn" | "off" | "doc" | "db" }) {
  if (kind === "ok") return <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />;
  if (kind === "db") return <Database aria-hidden="true" className="h-3.5 w-3.5" />;
  if (kind === "doc") return <FileSpreadsheet aria-hidden="true" className="h-3.5 w-3.5" />;
  if (kind === "off") return <CloudOff aria-hidden="true" className="h-3.5 w-3.5" />;
  if (kind === "warn") return <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />;
  return <HelpCircle aria-hidden="true" className="h-3.5 w-3.5" />;
}

export function ConnectivityBadge({ status, label }: { status: ConnectivityKind; label?: string }) {
  const entry = META[status] ?? { label: String(status), tone: "neutral" as const, kind: "warn" as const };
  return (
    <Badge tone={entry.tone}>
      <StatusIcon kind={entry.kind} />
      <span>{label ?? entry.label}</span>
    </Badge>
  );
}
