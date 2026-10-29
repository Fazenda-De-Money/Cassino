import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { LoadedManifest } from '../config/loader.js';
import type { ServiceStatus } from '../config/schema.js';
import { collectSystemHealth } from './probes.js';

export interface ObservabilityServiceMetric {
  id: string;
  terminal: string;
  version: string;
  status: ServiceStatus;
  available: 0 | 1;
  ready: 0 | 1;
  livenessLatencyMs: number | null;
  readinessLatencyMs: number | null;
  probeErrorRate: number | null;
  cpuPercent: number | null;
  rssMiB: number | null;
  queuePending: number | null;
  queueOpenDlq: number | null;
  expiredLeases: number | null;
  totalReclaimed: number | null;
  reconciliationAvailable: boolean;
}

export interface LocalObservabilitySnapshot {
  collectedAt: string;
  otelScope: string;
  overallStatus: 'ONLINE' | 'DEGRADED' | 'OFFLINE';
  prometheusPortBound: boolean;
  services: ObservabilityServiceMetric[];
}

function readServiceVersion(svcId: string, loaded: LoadedManifest): string {
  try {
    if (svcId === 'payment-simulator') {
      const pkg = JSON.parse(readFileSync(resolve(loaded.paths.paymentsDir, 'package.json'), 'utf8')) as {
        version?: string;
      };
      return pkg.version ?? '0.4.0';
    }
    if (svcId === 'backoffice') {
      const pkg = JSON.parse(
        readFileSync(resolve(loaded.paths.backofficeDir, 'apps/backoffice/package.json'), 'utf8')
      ) as { version?: string };
      return pkg.version ?? 'unknown';
    }
    if (svcId === 'player-frontend') {
      const p = resolve(loaded.paths.playerFrontendDir, 'package.json');
      if (existsSync(p)) {
        const pkg = JSON.parse(readFileSync(p, 'utf8')) as { version?: string };
        return pkg.version ?? 'unknown';
      }
    }
    if (svcId === 'financial-core') {
      const spec = resolve(loaded.paths.financialCoreDir, 'api/openapi.yaml');
      if (existsSync(spec)) {
        const m = readFileSync(spec, 'utf8').match(/^\s*version:\s*["']?([^\s"']+)["']?/m);
        return m?.[1] ?? 'openapi-3.1.0';
      }
    }
    if (svcId === 'game-engine') {
      const spec = resolve(loaded.paths.gameEngineDir, 'api/game-engine-openapi.yaml');
      if (existsSync(spec)) {
        const m = readFileSync(spec, 'utf8').match(/^\s*version:\s*["']?([^\s"']+)["']?/m);
        return m?.[1] ?? 'openapi-3.1.0';
      }
    }
  } catch {
    // fallback seguro
  }
  return 'local-host';
}

export async function collectLocalObservability(
  loaded: LoadedManifest
): Promise<LocalObservabilitySnapshot> {
  const health = await collectSystemHealth(loaded, { recordHistory: false });
  const promSvc = health.services.find((s) => s.id === 'prometheus');
  const services: ObservabilityServiceMetric[] = health.services.map((s) => ({
    id: s.id,
    terminal: s.terminal,
    version: readServiceVersion(s.id, loaded),
    status: s.status,
    available: s.status === 'ONLINE' || s.status === 'DEGRADED' ? 1 : 0,
    ready: s.readiness.ok ? 1 : 0,
    livenessLatencyMs: s.liveness.latencyMs,
    readinessLatencyMs: s.readiness.latencyMs,
    probeErrorRate: s.probeErrorRate,
    cpuPercent: s.process.cpuPercent,
    rssMiB: s.process.rssMiB,
    queuePending: s.queueMetrics?.pending ?? null,
    queueOpenDlq: s.queueMetrics?.openDlq ?? null,
    expiredLeases: s.queueMetrics?.expiredLeases ?? null,
    totalReclaimed: s.queueMetrics?.totalReclaimed ?? null,
    reconciliationAvailable: s.reconciliation !== null
  }));

  return {
    collectedAt: health.checkedAt,
    otelScope: 'core-zero.local-control-plane/0.9d',
    overallStatus: health.overallStatus,
    prometheusPortBound: promSvc?.status === 'ONLINE',
    services
  };
}

export function renderPrometheusMetricsText(snap: LocalObservabilitySnapshot): string {
  const lines: string[] = [
    '# HELP core_zero_service_up Disponibilidade local observada por servico (1=ONLINE/DEGRADED, 0=OFFLINE/NOT_CONFIGURED)',
    '# TYPE core_zero_service_up gauge'
  ];
  for (const s of snap.services) {
    lines.push(
      `core_zero_service_up{service="${s.id}",terminal="${s.terminal}",version="${s.version}",status="${s.status}"} ${s.available}`
    );
  }
  lines.push('# HELP core_zero_service_ready Readiness HTTP/TCP observado por servico');
  lines.push('# TYPE core_zero_service_ready gauge');
  for (const s of snap.services) {
    lines.push(`core_zero_service_ready{service="${s.id}"} ${s.ready}`);
  }
  lines.push('# HELP core_zero_probe_latency_ms Latencia de readiness observada em ms');
  lines.push('# TYPE core_zero_probe_latency_ms gauge');
  for (const s of snap.services) {
    if (s.readinessLatencyMs !== null) {
      lines.push(`core_zero_probe_latency_ms{service="${s.id}"} ${s.readinessLatencyMs}`);
    }
  }
  lines.push('# HELP core_zero_process_rss_mib Consumo real de memoria RSS em MiB');
  lines.push('# TYPE core_zero_process_rss_mib gauge');
  for (const s of snap.services) {
    if (s.rssMiB !== null) {
      lines.push(`core_zero_process_rss_mib{service="${s.id}"} ${s.rssMiB}`);
    }
  }
  lines.push('# HELP core_zero_process_cpu_percent Uso percentual de CPU do processo');
  lines.push('# TYPE core_zero_process_cpu_percent gauge');
  for (const s of snap.services) {
    if (s.cpuPercent !== null) {
      lines.push(`core_zero_process_cpu_percent{service="${s.id}"} ${s.cpuPercent}`);
    }
  }
  lines.push('# HELP core_zero_webhook_queue_pending Webhooks pendentes na fila local');
  lines.push('# TYPE core_zero_webhook_queue_pending gauge');
  for (const s of snap.services) {
    if (s.queuePending !== null) {
      lines.push(`core_zero_webhook_queue_pending{service="${s.id}"} ${s.queuePending}`);
      lines.push(`core_zero_webhook_dlq_open{service="${s.id}"} ${s.queueOpenDlq ?? 0}`);
      lines.push(`core_zero_webhook_expired_leases{service="${s.id}"} ${s.expiredLeases ?? 0}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
