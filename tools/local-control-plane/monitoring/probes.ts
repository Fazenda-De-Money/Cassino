import { evaluateServicePresence, type LoadedManifest } from '../config/loader.js';
import type { OwnedProcessRecord, ServiceSpec, ServiceStatus } from '../config/schema.js';
import { pruneDeadOwnedProcesses } from '../runtime/ownership.js';
import {
  findMatchingProcessesForService,
  listListeningTcpPorts,
  listRunningProcesses,
  probeTcpPort,
  type PortListenerInfo,
  type ProcessSample
} from '../runtime/ports.js';
import { appendStateHistoryIfChanged } from './state-history.js';

export interface ServiceHealthSnapshot {
  id: string;
  name: string;
  terminal: ServiceSpec['terminal'];
  kind: ServiceSpec['kind'];
  host: string;
  port: number;
  status: ServiceStatus;
  configured: boolean;
  configReasons: string[];
  liveness: { ok: boolean | null; statusCode: number | null; latencyMs: number | null; detail: string };
  readiness: { ok: boolean | null; statusCode: number | null; latencyMs: number | null; detail: string };
  probeErrorRate: number | null;
  originWorktree: string | null;
  dependencyChainOk: boolean;
  dependencies: { id: string; status: ServiceStatus }[];
  process: {
    activeCount: number;
    duplicateDetected: boolean;
    pids: number[];
    ownedByControlPlane: boolean;
    cpuPercent: number | null;
    rssMiB: number | null;
  };
  queueMetrics: {
    pending: number | null;
    processing: number | null;
    retrying: number | null;
    deadLettered: number | null;
    openDlq: number | null;
    expiredLeases: number | null;
    totalReclaimed: number | null;
  } | null;
  reconciliation: unknown;
}

async function fetchHttpProbe(
  url: string,
  expectedStatuses: number[],
  timeoutMs: number
): Promise<{
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  body: Record<string, unknown> | null;
  detail: string;
  unreachable: boolean;
}> {
  const start = performance.now();
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'manual'
    });
    const latencyMs = Number((performance.now() - start).toFixed(2));
    const text = await res.text();
    let body: Record<string, unknown> | null = null;
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      body = null;
    }
    const ok = expectedStatuses.includes(res.status);
    return {
      ok,
      statusCode: res.status,
      latencyMs,
      body,
      detail: `HTTP ${res.status} (${latencyMs}ms)`,
      unreachable: false
    };
  } catch (err) {
    const latencyMs = Number((performance.now() - start).toFixed(2));
    return {
      ok: false,
      statusCode: null,
      latencyMs,
      body: null,
      detail: err instanceof Error ? err.message : String(err),
      unreachable: true
    };
  }
}

function classifyHttpServiceStatus(opts: {
  tcpOpen: boolean;
  liveOk: boolean;
  liveUnreachable: boolean;
  readyOk: boolean;
  readyUnreachable: boolean;
  processCount: number;
}): ServiceStatus {
  if (!opts.tcpOpen && opts.processCount === 0 && opts.liveUnreachable) return 'OFFLINE';
  if (opts.liveOk && opts.readyOk) return 'ONLINE';
  if (opts.liveOk && !opts.readyOk) return 'DEGRADED';
  if (opts.tcpOpen && (opts.liveUnreachable || opts.readyUnreachable)) return 'UNAVAILABLE';
  return 'DEGRADED';
}

export async function probeService(
  svc: ServiceSpec,
  ctx: {
    processes: ProcessSample[];
    listeners: PortListenerInfo[];
    ownedRecords: OwnedProcessRecord[];
  }
): Promise<ServiceHealthSnapshot> {
  const presence = evaluateServicePresence(svc);
  const matched = findMatchingProcessesForService(svc, ctx.processes, ctx.listeners);
  const pids = matched.map((m) => m.pid);
  const owned = ctx.ownedRecords.some((r) => r.serviceId === svc.id && pids.includes(r.pid));
  const cpuSum =
    matched.length > 0
      ? Number(matched.reduce((acc, m) => acc + (m.cpuPercent ?? 0), 0).toFixed(2))
      : null;
  const rssSum =
    matched.length > 0
      ? Number(matched.reduce((acc, m) => acc + (m.rssMiB ?? 0), 0).toFixed(2))
      : null;

  if (!presence.configured) {
    return {
      id: svc.id,
      name: svc.name,
      terminal: svc.terminal,
      kind: svc.kind,
      host: svc.host,
      port: svc.port,
      status: 'NOT_CONFIGURED',
      configured: false,
      configReasons: presence.reasons,
      liveness: { ok: null, statusCode: null, latencyMs: null, detail: 'Não configurado neste host' },
      readiness: { ok: null, statusCode: null, latencyMs: null, detail: 'Não configurado neste host' },
      probeErrorRate: null,
      originWorktree: svc.worktreePath,
      dependencyChainOk: false,
      dependencies: [],
      process: {
        activeCount: pids.length,
        duplicateDetected: pids.length > 1,
        pids,
        ownedByControlPlane: owned,
        cpuPercent: cpuSum,
        rssMiB: rssSum
      },
      queueMetrics: null,
      reconciliation: null
    };
  }

  const tcp = await probeTcpPort(svc.host, svc.port, svc.health.timeoutMs);
  if (svc.health.type === 'tcp') {
    const status: ServiceStatus = tcp.open ? 'ONLINE' : matched.length > 0 ? 'UNAVAILABLE' : 'OFFLINE';
    return {
      id: svc.id,
      name: svc.name,
      terminal: svc.terminal,
      kind: svc.kind,
      host: svc.host,
      port: svc.port,
      status,
      configured: true,
      configReasons: [],
      liveness: {
        ok: tcp.open,
        statusCode: null,
        latencyMs: tcp.latencyMs,
        detail: tcp.open ? `TCP conectado (${tcp.latencyMs}ms)` : tcp.error ?? 'TCP fechado'
      },
      readiness: {
        ok: tcp.open,
        statusCode: null,
        latencyMs: tcp.latencyMs,
        detail: tcp.open ? 'TCP pronto' : 'Porta inacessível'
      },
      probeErrorRate: tcp.open ? 0 : 1,
      originWorktree: svc.worktreePath,
      dependencyChainOk: true,
      dependencies: [],
      process: {
        activeCount: pids.length,
        duplicateDetected: pids.length > 1,
        pids,
        ownedByControlPlane: owned,
        cpuPercent: cpuSum,
        rssMiB: rssSum
      },
      queueMetrics: null,
      reconciliation: null
    };
  }

  const livePath = svc.health.livenessPath ?? '/';
  const readyPath = svc.health.readinessPath ?? livePath;
  const base = `http://${svc.host}:${svc.port}`;
  const live = await fetchHttpProbe(`${base}${livePath}`, svc.health.expectedStatuses, svc.health.timeoutMs);
  const ready =
    readyPath === livePath
      ? live
      : await fetchHttpProbe(`${base}${readyPath}`, svc.health.expectedStatuses, svc.health.timeoutMs);

  const probeFailures = (live.ok ? 0 : 1) + (ready.ok ? 0 : 1);
  const status = classifyHttpServiceStatus({
    tcpOpen: tcp.open,
    liveOk: live.ok,
    liveUnreachable: live.unreachable,
    readyOk: ready.ok,
    readyUnreachable: ready.unreachable,
    processCount: pids.length
  });

  const workerObj = (ready.body?.worker as Record<string, unknown> | undefined) ?? undefined;
  const queueObj = (workerObj?.queue as Record<string, unknown> | undefined) ?? undefined;
  const queueMetrics = queueObj
    ? {
        pending: typeof queueObj.pending === 'number' ? queueObj.pending : null,
        processing: typeof queueObj.processing === 'number' ? queueObj.processing : null,
        retrying: typeof queueObj.retrying === 'number' ? queueObj.retrying : null,
        deadLettered: typeof queueObj.deadLettered === 'number' ? queueObj.deadLettered : null,
        openDlq: typeof queueObj.openDlq === 'number' ? queueObj.openDlq : null,
        expiredLeases: typeof queueObj.expiredLeases === 'number' ? queueObj.expiredLeases : null,
        totalReclaimed: typeof queueObj.totalReclaimed === 'number' ? queueObj.totalReclaimed : null
      }
    : null;

  return {
    id: svc.id,
    name: svc.name,
    terminal: svc.terminal,
    kind: svc.kind,
    host: svc.host,
    port: svc.port,
    status,
    configured: true,
    configReasons: [],
    liveness: {
      ok: live.ok,
      statusCode: live.statusCode,
      latencyMs: live.latencyMs,
      detail: live.detail
    },
    readiness: {
      ok: ready.ok,
      statusCode: ready.statusCode,
      latencyMs: ready.latencyMs,
      detail: ready.detail
    },
    probeErrorRate: Number((probeFailures / 2).toFixed(2)),
    originWorktree: svc.worktreePath,
    dependencyChainOk: true,
    dependencies: [],
    process: {
      activeCount: pids.length,
      duplicateDetected: pids.length > 1,
      pids,
      ownedByControlPlane: owned,
      cpuPercent: cpuSum,
      rssMiB: rssSum
    },
    queueMetrics,
    reconciliation: ready.body?.lastReconciliation ?? null
  };
}

export async function collectSystemHealth(
  loaded: LoadedManifest,
  opts?: { recordHistory?: boolean }
): Promise<{
  checkedAt: string;
  envProfile: string;
  overallStatus: 'ONLINE' | 'DEGRADED' | 'OFFLINE';
  services: ServiceHealthSnapshot[];
}> {
  const processes = listRunningProcesses();
  const listeners = listListeningTcpPorts();
  const ownedRecords = pruneDeadOwnedProcesses(loaded.paths.ownedPidsFile);

  const snapshots = await Promise.all(
    loaded.manifest.services.map((svc) =>
      probeService(svc, { processes, listeners, ownedRecords })
    )
  );
  const byId = new Map(snapshots.map((s) => [s.id, s]));
  for (const snap of snapshots) {
    const spec = loaded.manifest.services.find((s) => s.id === snap.id);
    snap.dependencies = (spec?.dependsOn ?? []).map((depId) => ({
      id: depId,
      status: byId.get(depId)?.status ?? 'UNAVAILABLE'
    }));
    snap.dependencyChainOk = snap.dependencies.every((d) => d.status === 'ONLINE');
    if (snap.status === 'ONLINE' && !snap.dependencyChainOk) {
      snap.status = 'DEGRADED';
    }
  }

  const configured = snapshots.filter((s) => s.status !== 'NOT_CONFIGURED');
  const onlineCount = configured.filter((s) => s.status === 'ONLINE').length;
  const overallStatus =
    onlineCount === 0
      ? 'OFFLINE'
      : configured.some((s) => s.status === 'DEGRADED' || s.status === 'UNAVAILABLE')
        ? 'DEGRADED'
        : 'ONLINE';

  const checkedAt = new Date().toISOString();
  if (opts?.recordHistory !== false) {
    appendStateHistoryIfChanged(loaded.paths.stateHistoryFile, {
      timestamp: checkedAt,
      envProfile: loaded.paths.envProfile,
      overallStatus,
      services: Object.fromEntries(snapshots.map((s) => [s.id, s.status]))
    });
  }

  return {
    checkedAt,
    envProfile: loaded.paths.envProfile,
    overallStatus,
    services: snapshots
  };
}
