import { spawn } from 'node:child_process';
import { mkdirSync, openSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { evaluateServicePresence, type LoadedManifest } from '../config/loader.js';
import type { OwnedProcessRecord, ServiceSpec } from '../config/schema.js';
import {
  isOwnedRunningProcess,
  isProcessAlive,
  pruneDeadOwnedProcesses,
  registerOwnedProcess,
  unregisterOwnedProcess
} from './ownership.js';
import { probeTcpPort } from './ports.js';

export interface StartOutcome {
  serviceId: string;
  action:
    | 'STARTED'
    | 'ALREADY_RUNNING_OWNED'
    | 'ALREADY_RUNNING_EXTERNAL'
    | 'SKIPPED_NOT_CONFIGURED'
    | 'NO_START_COMMAND'
    | 'FAILED';
  pid?: number;
  detail: string;
}

export interface StopOutcome {
  serviceId: string;
  action: 'STOPPED_GRACEFULLY' | 'STOPPED_SIGKILL' | 'NOT_RUNNING' | 'REFUSED_EXTERNAL_UNOWNED';
  pid?: number;
  detail: string;
}

export function resolveDependencyOrder(services: ServiceSpec[], targetIds?: string[]): ServiceSpec[] {
  const byId = new Map(services.map((s) => [s.id, s]));
  const needed = new Set<string>();
  const visit = (id: string) => {
    if (needed.has(id)) return;
    const svc = byId.get(id);
    if (!svc) throw new Error(`Serviço desconhecido no grafo: '${id}'.`);
    for (const dep of svc.dependsOn) visit(dep);
    needed.add(id);
  };
  for (const id of targetIds && targetIds.length > 0 ? targetIds : services.map((s) => s.id)) {
    visit(id);
  }

  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  for (const id of needed) {
    const svc = byId.get(id)!;
    const deps = svc.dependsOn.filter((d) => needed.has(d));
    inDegree.set(id, deps.length);
    for (const d of deps) {
      const list = dependents.get(d) ?? [];
      list.push(id);
      dependents.set(d, list);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const ordered: ServiceSpec[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    ordered.push(byId.get(curr)!);
    for (const nxt of dependents.get(curr) ?? []) {
      const nextDeg = (inDegree.get(nxt) ?? 0) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }
  if (ordered.length !== needed.size) {
    throw new Error('Ciclo detectado no grafo de dependências de serviços.');
  }
  return ordered;
}

export async function waitForServiceReadiness(svc: ServiceSpec): Promise<{
  ready: boolean;
  detail: string;
}> {
  const deadline = Date.now() + svc.startTimeoutMs;
  let lastError = 'Timeout aguardando readiness';
  while (Date.now() < deadline) {
    if (svc.health.type === 'tcp') {
      const tcp = await probeTcpPort(svc.host, svc.port, svc.health.timeoutMs);
      if (tcp.open) return { ready: true, detail: `TCP ${svc.host}:${svc.port} pronto (${tcp.latencyMs}ms)` };
      lastError = tcp.error ?? 'TCP fechado';
    } else {
      const path = svc.health.readinessPath ?? svc.health.livenessPath ?? '/';
      try {
        const res = await fetch(`http://${svc.host}:${svc.port}${path}`, {
          signal: AbortSignal.timeout(svc.health.timeoutMs),
          redirect: 'manual'
        });
        if (svc.health.expectedStatuses.includes(res.status)) {
          return { ready: true, detail: `HTTP ${res.status} em ${path}` };
        }
        lastError = `HTTP ${res.status} inesperado em ${path}`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return { ready: false, detail: lastError };
}

export async function startService(
  loaded: LoadedManifest,
  serviceId: string,
  extraEnv: NodeJS.ProcessEnv = process.env
): Promise<StartOutcome> {
  const svc = loaded.manifest.services.find((s) => s.id === serviceId);
  if (!svc) {
    return { serviceId, action: 'FAILED', detail: `Serviço '${serviceId}' não encontrado no manifesto.` };
  }

  const presence = evaluateServicePresence(svc);
  if (!presence.configured) {
    return {
      serviceId,
      action: 'SKIPPED_NOT_CONFIGURED',
      detail: presence.reasons.join('; ')
    };
  }

  const owned = pruneDeadOwnedProcesses(loaded.paths.ownedPidsFile);
  const existingOwned = owned.find((r) => r.serviceId === svc.id);
  if (existingOwned && isOwnedRunningProcess(existingOwned)) {
    return {
      serviceId,
      action: 'ALREADY_RUNNING_OWNED',
      pid: existingOwned.pid,
      detail: `Já ativo sob posse do Control Plane (PID ${existingOwned.pid}).`
    };
  }

  const tcp = await probeTcpPort(svc.host, svc.port, 800);
  if (tcp.open) {
    return {
      serviceId,
      action: 'ALREADY_RUNNING_EXTERNAL',
      detail: `Porta ${svc.host}:${svc.port} já atendida por processo externo; preservação ativa.`
    };
  }

  if (!svc.start) {
    return {
      serviceId,
      action: 'NO_START_COMMAND',
      detail: 'Serviço configurado sem comando start dedicado no Control Plane.'
    };
  }

  const maxAttempts =
    svc.restartPolicy.condition === 'on-failure' ? 1 + svc.restartPolicy.maxRestarts : 1;
  let lastFailure = 'Falha desconhecida ao inicializar processo';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const logPath = svc.logFile ?? resolve(loaded.paths.logsDir, `${svc.id}.log`);
    mkdirSync(dirname(logPath), { recursive: true, mode: 0o700 });
    const outFd = openSync(logPath, 'a', 0o600);
    const child = spawn(svc.start.command, svc.start.args, {
      cwd: svc.start.cwd,
      env: { ...extraEnv, ...svc.start.env },
      detached: true,
      stdio: ['ignore', outFd, outFd]
    });
    const pid = child.pid;
    child.unref();
    if (!pid) {
      lastFailure = 'Sistema operacional não retornou PID ao iniciar processo.';
      continue;
    }

    const record: OwnedProcessRecord = {
      serviceId: svc.id,
      pid,
      startedAt: new Date().toISOString(),
      command: svc.start.command,
      cwd: svc.start.cwd,
      logFile: logPath,
      restarts: attempt - 1
    };
    registerOwnedProcess(loaded.paths.ownedPidsFile, record);

    const readiness = await waitForServiceReadiness(svc);
    if (readiness.ready && isProcessAlive(pid)) {
      return {
        serviceId,
        action: 'STARTED',
        pid,
        detail: `${readiness.detail} (tentativa ${attempt}/${maxAttempts})`
      };
    }

    lastFailure = readiness.detail;
    if (isProcessAlive(pid)) {
      try {
        process.kill(-pid, 'SIGTERM');
      } catch {
        try {
          process.kill(pid, 'SIGTERM');
        } catch {
          // ignore
        }
      }
    }
    unregisterOwnedProcess(loaded.paths.ownedPidsFile, pid);
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, svc.restartPolicy.backoffMs));
    }
  }

  return { serviceId, action: 'FAILED', detail: lastFailure };
}

export async function stopOwnedService(
  loaded: LoadedManifest,
  serviceId: string
): Promise<StopOutcome> {
  const svc = loaded.manifest.services.find((s) => s.id === serviceId);
  if (!svc) {
    return { serviceId, action: 'NOT_RUNNING', detail: `Serviço '${serviceId}' não cadastrado.` };
  }

  const owned = pruneDeadOwnedProcesses(loaded.paths.ownedPidsFile);
  const record = owned.find((r) => r.serviceId === svc.id);
  if (!record || !isOwnedRunningProcess(record)) {
    const tcp = await probeTcpPort(svc.host, svc.port, 600);
    if (tcp.open) {
      return {
        serviceId,
        action: 'REFUSED_EXTERNAL_UNOWNED',
        detail: `Porta ${svc.port} ocupada por processo externo sem posse do Control Plane; stop bloqueado.`
      };
    }
    return { serviceId, action: 'NOT_RUNNING', detail: 'Nenhum processo próprio ativo.' };
  }

  const signalGroupOrPid = (sig: NodeJS.Signals) => {
    try {
      process.kill(-record.pid, sig);
    } catch {
      process.kill(record.pid, sig);
    }
  };

  try {
    signalGroupOrPid('SIGTERM');
  } catch {
    unregisterOwnedProcess(loaded.paths.ownedPidsFile, record.pid);
    return { serviceId, action: 'NOT_RUNNING', pid: record.pid, detail: 'Processo já encerrado.' };
  }

  const deadline = Date.now() + svc.stopGraceMs;
  while (Date.now() < deadline) {
    if (!isProcessAlive(record.pid)) {
      unregisterOwnedProcess(loaded.paths.ownedPidsFile, record.pid);
      return {
        serviceId,
        action: 'STOPPED_GRACEFULLY',
        pid: record.pid,
        detail: `Encerrado via SIGTERM (PID ${record.pid}).`
      };
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  try {
    signalGroupOrPid('SIGKILL');
  } catch {
    // já finalizou no limite do grace
  }
  unregisterOwnedProcess(loaded.paths.ownedPidsFile, record.pid);
  return {
    serviceId,
    action: 'STOPPED_SIGKILL',
    pid: record.pid,
    detail: `Grace period (${svc.stopGraceMs}ms) expirado; encerrado com SIGKILL (PID ${record.pid}).`
  };
}
