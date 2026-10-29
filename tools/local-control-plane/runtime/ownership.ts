import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';
import { OwnedProcessRecordSchema, type OwnedProcessRecord } from '../config/schema.js';
import { readProcCmdline } from './ports.js';

const OwnedRegistrySchema = z.object({
  schemaVersion: z.literal('1.0'),
  records: z.array(OwnedProcessRecordSchema)
});

export function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function loadOwnedProcesses(filePath: string): OwnedProcessRecord[] {
  if (!existsSync(filePath)) return [];
  try {
    const parsed = OwnedRegistrySchema.safeParse(JSON.parse(readFileSync(filePath, 'utf8')));
    return parsed.success ? parsed.data.records : [];
  } catch {
    return [];
  }
}

export function saveOwnedProcesses(filePath: string, records: OwnedProcessRecord[]): void {
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  const payload = JSON.stringify({ schemaVersion: '1.0', records }, null, 2);
  writeFileSync(filePath, `${payload}\n`, { encoding: 'utf8', mode: 0o600 });
}

export function registerOwnedProcess(
  filePath: string,
  record: OwnedProcessRecord
): OwnedProcessRecord[] {
  const existing = loadOwnedProcesses(filePath).filter(
    (r) => r.serviceId !== record.serviceId && isProcessAlive(r.pid)
  );
  existing.push(record);
  saveOwnedProcesses(filePath, existing);
  return existing;
}

export function unregisterOwnedProcess(filePath: string, pid: number): OwnedProcessRecord[] {
  const remaining = loadOwnedProcesses(filePath).filter((r) => r.pid !== pid);
  saveOwnedProcesses(filePath, remaining);
  return remaining;
}

export function isOwnedRunningProcess(record: OwnedProcessRecord): boolean {
  if (!isProcessAlive(record.pid)) return false;
  const cmdline = readProcCmdline(record.pid);
  if (cmdline === null) return false;
  const cmdBase = record.command.split('/').pop() ?? record.command;
  return cmdline.includes(cmdBase);
}

export function pruneDeadOwnedProcesses(filePath: string): OwnedProcessRecord[] {
  const current = loadOwnedProcesses(filePath);
  const alive = current.filter((r) => isOwnedRunningProcess(r));
  if (alive.length !== current.length) {
    saveOwnedProcesses(filePath, alive);
  }
  return alive;
}
