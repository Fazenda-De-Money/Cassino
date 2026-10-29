import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ServiceStatus } from '../config/schema.js';

export interface StateHistoryEntry {
  timestamp: string;
  envProfile: string;
  overallStatus: 'ONLINE' | 'DEGRADED' | 'OFFLINE';
  services: Record<string, ServiceStatus>;
}

export function readRecentStateHistory(filePath: string, limit = 20): StateHistoryEntry[] {
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  const entries: StateHistoryEntry[] = [];
  for (const line of raw.split('\n').slice(-limit)) {
    try {
      entries.push(JSON.parse(line) as StateHistoryEntry);
    } catch {
      // ignora linha corrompida isolada
    }
  }
  return entries;
}

export function appendStateHistoryIfChanged(
  filePath: string,
  entry: StateHistoryEntry
): { appended: boolean; entry: StateHistoryEntry } {
  const recent = readRecentStateHistory(filePath, 1);
  const last = recent[recent.length - 1];
  if (
    last &&
    last.overallStatus === entry.overallStatus &&
    JSON.stringify(last.services) === JSON.stringify(entry.services)
  ) {
    return { appended: false, entry };
  }
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  appendFileSync(filePath, `${JSON.stringify(entry)}\n`, { encoding: 'utf8', mode: 0o600 });
  return { appended: true, entry };
}
