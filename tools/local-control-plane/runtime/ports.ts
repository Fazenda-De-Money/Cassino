import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import type { ServiceSpec } from '../config/schema.js';

export interface ProcessSample {
  pid: number;
  ppid: number;
  cpuPercent: number | null;
  memPercent: number | null;
  rssMiB: number | null;
  args: string;
}

export interface PortListenerInfo {
  port: number;
  bindAddress: string;
  pid: number | null;
  processName: string | null;
}

export async function probeTcpPort(host: string, port: number, timeoutMs = 1500): Promise<{
  open: boolean;
  latencyMs: number;
  error?: string;
}> {
  const start = performance.now();
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    let settled = false;
    const finish = (open: boolean, error?: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ open, latencyMs: Number((performance.now() - start).toFixed(2)), error });
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false, `TCP timeout (${timeoutMs}ms)`));
    socket.once('error', (err) => finish(false, err.message));
  });
}

export function listListeningTcpPorts(): PortListenerInfo[] {
  try {
    const out = execFileSync('ss', ['-tlnpH'], { encoding: 'utf8', timeout: 2500 });
    const result: PortListenerInfo[] = [];
    for (const line of out.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const cols = trimmed.split(/\s+/);
      const local = cols[3] ?? '';
      const idx = local.lastIndexOf(':');
      if (idx === -1) continue;
      const bindAddress = local.slice(0, idx);
      const port = Number(local.slice(idx + 1));
      if (!Number.isInteger(port)) continue;
      const pidMatch = trimmed.match(/pid=(\d+)/);
      const procMatch = trimmed.match(/\(\("([^"]+)"/);
      result.push({
        port,
        bindAddress,
        pid: pidMatch ? Number(pidMatch[1]) : null,
        processName: procMatch?.[1] ?? null
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function listRunningProcesses(): ProcessSample[] {
  try {
    const out = execFileSync('ps', ['-eo', 'pid=,ppid=,%cpu=,%mem=,rss=,args='], {
      encoding: 'utf8',
      timeout: 2500
    });
    const list: ProcessSample[] = [];
    for (const line of out.split('\n')) {
      const m = line.trim().match(/^(\d+)\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+(\d+)\s+(.+)$/);
      if (!m) continue;
      list.push({
        pid: Number(m[1]),
        ppid: Number(m[2]),
        cpuPercent: Number(m[3]),
        memPercent: Number(m[4]),
        rssMiB: Number((Number(m[5]) / 1024).toFixed(2)),
        args: m[6] ?? ''
      });
    }
    return list;
  } catch {
    return [];
  }
}

export function readProcCmdline(pid: number): string | null {
  try {
    const raw = readFileSync(`/proc/${pid}/cmdline`);
    return raw.toString('utf8').replaceAll('\0', ' ').trim();
  } catch {
    return null;
  }
}

export function findMatchingProcessesForService(
  svc: ServiceSpec,
  processes: ProcessSample[],
  listeners: PortListenerInfo[]
): ProcessSample[] {
  const byPid = new Map<number, ProcessSample>();
  const listenerForPort = listeners.find((l) => l.port === svc.port && l.pid !== null);
  if (listenerForPort?.pid) {
    const sample = processes.find((p) => p.pid === listenerForPort.pid);
    if (sample) byPid.set(sample.pid, sample);
  }
  if (svc.processMatchTokens.length > 0) {
    for (const p of processes) {
      if (p.pid === process.pid || p.ppid === process.pid) continue;
      if (p.args.includes('local-control-plane')) continue;
      const matchesAll = svc.processMatchTokens.every((tok) => p.args.includes(tok));
      if (matchesAll) {
        // Ignora forks internos de PostgreSQL quando o parent já está mapeado como postmaster
        if (svc.id === 'postgres' && p.args.includes('postgres:') && byPid.size > 0) continue;
        byPid.set(p.pid, p);
      }
    }
  }
  return Array.from(byPid.values());
}
