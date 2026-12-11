import fs from "node:fs";
import { getDb } from "@/db";
import { ensurePlayerServicesSchema } from "@/db/migrations/player-services-01";
import { scanTicketAttachment } from "@/lib/services/support-player-service";
import { SCAN_STATUS_CLEAN, SCAN_STATUS_FAILED, SCAN_STATUS_INFECTED, SCAN_STATUS_PENDING } from "@/lib/support/file-storage";
import type { AuthenticatedActor } from "@/lib/types";

let queueRunning = false;

/** Pico transiente observado do clamscan com 3,64M assinaturas (1000,7 MB -> margem 1050 MB) + reserva SO (400 MB). */
export const DEFAULT_CLAMSCAN_PEAK_MB = 1050;
export const DEFAULT_OS_RESERVE_MB = 400;
export const DEFAULT_CLAMSCAN_MIN_FREE_MEM_MB = DEFAULT_CLAMSCAN_PEAK_MB + DEFAULT_OS_RESERVE_MB;
export const DEFAULT_CLAMD_MIN_FREE_MEM_MB = DEFAULT_OS_RESERVE_MB;

export type AvMemoryProfile = {
  scannerProfile: "clamscan_ondemand" | "clamd_resident";
  estimatedPeakMb: number;
  osReserveMb: number;
  minFreeMemMb: number;
};

export function readMemAvailableMb(): number | null {
  try {
    const raw = fs.readFileSync("/proc/meminfo", "utf8");
    const m = /^MemAvailable:\s+(\d+)\s+kB$/m.exec(raw);
    return m ? Math.floor(Number(m[1]) / 1024) : null;
  } catch {
    return null;
  }
}

export function resolveAvMemoryProfile(env: Record<string, string | undefined> = process.env): AvMemoryProfile {
  const preferClamd = env.IGC_AV_PREFER_CLAMD === "true";
  const scannerProfile = preferClamd ? "clamd_resident" : "clamscan_ondemand";
  const reserveRaw = Number(env.IGC_AV_OS_RESERVE_MB ?? DEFAULT_OS_RESERVE_MB);
  const osReserveMb = Number.isFinite(reserveRaw) && reserveRaw >= 0 ? reserveRaw : DEFAULT_OS_RESERVE_MB;
  const estimatedPeakMb = preferClamd ? 0 : DEFAULT_CLAMSCAN_PEAK_MB;
  const computedMin = Math.max(DEFAULT_CLAMD_MIN_FREE_MEM_MB, estimatedPeakMb + osReserveMb);
  const overrideRaw = env.IGC_AV_MIN_FREE_MEM_MB !== undefined ? Number(env.IGC_AV_MIN_FREE_MEM_MB) : NaN;
  const minFreeMemMb = Number.isFinite(overrideRaw) && overrideRaw >= 0 ? overrideRaw : computedMin;
  return { scannerProfile, estimatedPeakMb, osReserveMb, minFreeMemMb };
}

export function resolveAvMinFreeMemMb(env: Record<string, string | undefined> = process.env): number {
  return resolveAvMemoryProfile(env).minFreeMemMb;
}

export function getAttachmentQueueStats() {
  const db = getDb();
  ensurePlayerServicesSchema(db);
  const rows = db
    .prepare("SELECT scan_status, COUNT(*) AS cnt FROM support_attachments GROUP BY scan_status")
    .all() as Array<{ scan_status: string; cnt: number }>;
  const counts = Object.fromEntries(rows.map((r) => [r.scan_status, r.cnt]));
  const profile = resolveAvMemoryProfile();
  return {
    running: queueRunning,
    concurrencyLimit: 1,
    scannerProfile: profile.scannerProfile,
    estimatedPeakMb: profile.estimatedPeakMb,
    osReserveMb: profile.osReserveMb,
    minFreeMemMb: profile.minFreeMemMb,
    memAvailableMb: readMemAvailableMb(),
    counts: {
      PENDING_SCAN: counts[SCAN_STATUS_PENDING] ?? 0,
      SCANNING: counts.SCANNING ?? 0,
      CLEAN: counts[SCAN_STATUS_CLEAN] ?? 0,
      INFECTED: counts[SCAN_STATUS_INFECTED] ?? 0,
      SCAN_FAILED: counts[SCAN_STATUS_FAILED] ?? 0,
    },
  };
}

/**
 * Drena sequencialmente (concorrência = 1) anexos em quarentena respeitando pressão de memória do host.
 * Se a memória disponível estiver abaixo do limite proporcional ao scanner ou se o scanner falhar,
 * os arquivos permanecem em quarentena (HTTP 423 fail-closed).
 */
export async function drainAttachmentScanQueue(input: {
  actor: AuthenticatedActor;
  ipHash: string;
  limit?: number;
}) {
  if (queueRunning) {
    return { busy: true, deferredForMemory: false, processed: 0, clean: 0, infected: 0, failed: 0, stats: getAttachmentQueueStats() };
  }

  const profile = resolveAvMemoryProfile();
  const minMem = profile.minFreeMemMb;
  const avail = readMemAvailableMb();
  if (avail !== null && avail < minMem) {
    return {
      busy: false,
      deferredForMemory: true,
      memoryUnavailableReason: `MemAvailable ${avail} MB < mínimo requerido ${minMem} MB (pico ${profile.estimatedPeakMb} MB + reserva SO ${profile.osReserveMb} MB)`,
      processed: 0,
      clean: 0,
      infected: 0,
      failed: 0,
      stats: getAttachmentQueueStats(),
    };
  }

  queueRunning = true;
  let processed = 0;
  let clean = 0;
  let infected = 0;
  let failed = 0;

  try {
    const db = getDb();
    ensurePlayerServicesSchema(db);
    const maxItems = Math.min(25, Math.max(1, input.limit ?? 10));
    const pending = db
      .prepare(
        `SELECT id, ticket_id FROM support_attachments
         WHERE quarantine_status = 'QUARANTINED' AND scan_status IN ('PENDING_SCAN', 'SCAN_FAILED')
         ORDER BY created_at ASC LIMIT ?`,
      )
      .all(maxItems) as Array<{ id: string; ticket_id: string }>;

    for (const item of pending) {
      const memNow = readMemAvailableMb();
      if (memNow !== null && memNow < minMem) break;

      const updated = (await scanTicketAttachment({
        actor: input.actor,
        ticketId: item.ticket_id,
        attachmentId: item.id,
        ipHash: input.ipHash,
      })) as { scan_status: string } | undefined;

      processed++;
      if (updated?.scan_status === SCAN_STATUS_CLEAN) clean++;
      else if (updated?.scan_status === SCAN_STATUS_INFECTED) infected++;
      else failed++;
    }
  } finally {
    queueRunning = false;
  }

  return { busy: false, deferredForMemory: false, processed, clean, infected, failed, stats: getAttachmentQueueStats() };
}
