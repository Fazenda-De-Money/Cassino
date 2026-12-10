"use client";

import { useEffect } from "react";
import { reportNavigationError } from "./TelemetryBeacon";

export function ReportNavigationError({ kind }: { kind: "not_found" | "client_error" }) {
  useEffect(() => reportNavigationError(kind), [kind]);
  return null;
}
