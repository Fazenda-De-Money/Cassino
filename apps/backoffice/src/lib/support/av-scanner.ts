import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const CHUNK_SIZE = 32 * 1024;

export interface ClamscanConfig {
  binPath: string;
  dbDir: string;
  ldLibraryPath?: string;
  certsDir?: string;
  timeoutMs: number;
}

export function resolveClamscanConfig(env: NodeJS.ProcessEnv = process.env): ClamscanConfig | null {
  const binPath = (env.IGC_AV_CLAMSCAN_BIN ?? "").trim();
  const dbDir = (env.IGC_AV_CLAMSCAN_DB_DIR ?? "").trim();
  if (!binPath || !dbDir) return null;
  if (!fs.existsSync(binPath) || !fs.existsSync(dbDir)) return null;
  const timeoutMs = Math.min(45_000, Math.max(1000, Number(env.IGC_AV_CLAMSCAN_TIMEOUT_MS ?? 20_000) || 20_000));
  return {
    binPath,
    dbDir,
    ldLibraryPath: (env.IGC_AV_CLAMSCAN_LD_LIBRARY_PATH ?? "").trim() || undefined,
    certsDir: (env.IGC_AV_CVD_CERTS_DIR ?? "").trim() || undefined,
    timeoutMs,
  };
}

/**
 * Executa clamscan sob demanda via arquivo temporário isolado (sem daemon residente).
 * Zero shell; garante limpeza do arquivo temporário mesmo em erro/timeout.
 */
export async function scanBufferWithClamscan(cfg: ClamscanConfig, buffer: Buffer): Promise<AvScanOutcome> {
  const tmpFile = path.join(os.tmpdir(), `cz-av-${crypto.randomUUID()}.bin`);
  fs.writeFileSync(tmpFile, buffer, { mode: 0o600 });
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  if (cfg.ldLibraryPath) childEnv.LD_LIBRARY_PATH = cfg.ldLibraryPath;
  if (cfg.certsDir) childEnv.CVD_CERTS_DIR = cfg.certsDir;

  return new Promise((resolve) => {
    execFile(
      cfg.binPath,
      ["--no-summary", "--database", cfg.dbDir, tmpFile],
      { env: childEnv, timeout: cfg.timeoutMs, maxBuffer: 512 * 1024 },
      (err, stdout, stderr) => {
        try {
          fs.rmSync(tmpFile, { force: true });
        } catch {}
        const out = `${stdout ?? ""}\n${stderr ?? ""}`.trim();
        if (!err) {
          resolve({ status: "CLEAN", signature: null, detail: "clamscan: OK" });
          return;
        }
        const errCode = (err as { code?: unknown }).code;
        if (errCode === 1) {
          const found = /:\s*(.+?)\s+FOUND/i.exec(out);
          resolve({
            status: "INFECTED",
            signature: found ? found[1].trim() : "MALWARE_DETECTED",
            detail: out.slice(0, 140),
          });
          return;
        }
        resolve({
          status: "SCAN_FAILED",
          signature: null,
          detail: (err.killed ? "CLAMSCAN_TIMEOUT" : out || err.message).slice(0, 120),
        });
      },
    );
  });
}

export interface AvScannerConfig {
  host: string;
  port: number;
  timeoutMs: number;
}

export type AvScanOutcome =
  | { status: "CLEAN"; signature: null; detail: string }
  | { status: "INFECTED"; signature: string; detail: string }
  | { status: "SCAN_FAILED"; signature: null; detail: string };

export function resolveAvScannerConfig(env: NodeJS.ProcessEnv = process.env): AvScannerConfig | null {
  const raw = (env.IGC_AV_SCANNER_ADDR ?? "").trim();
  if (!raw) return null;
  const match = /^(\[[0-9a-f:]+\]|[a-z0-9.-]+):(\d{1,5})$/i.exec(raw);
  if (!match) {
    throw new Error("AV_SCANNER_ADDR_INVALID");
  }
  const host = match[1].replace(/^\[|\]$/g, "").toLowerCase();
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error("AV_NON_LOOPBACK_FORBIDDEN");
  }
  const port = Number(match[2]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("AV_SCANNER_PORT_INVALID");
  }
  const timeoutMs = Math.min(15_000, Math.max(200, Number(env.IGC_AV_TIMEOUT_MS ?? 3000) || 3000));
  return { host, port, timeoutMs };
}

/**
 * Cliente ClamAV clamd TCP (protocolo zINSTREAM\0).
 * Qualquer erro de rede, timeout ou resposta inesperada retorna SCAN_FAILED (fail-closed).
 */
export async function scanBufferWithClamd(cfg: AvScannerConfig, buffer: Buffer): Promise<AvScanOutcome> {
  if (!LOOPBACK_HOSTS.has(cfg.host.toLowerCase())) {
    return { status: "SCAN_FAILED", signature: null, detail: "AV_NON_LOOPBACK_FORBIDDEN" };
  }
  return new Promise((resolve) => {
    const sock = net.connect({ host: cfg.host, port: cfg.port });
    const chunks: Buffer[] = [];
    let settled = false;

    const finish = (outcome: AvScanOutcome) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(outcome);
    };

    sock.setTimeout(cfg.timeoutMs, () => finish({ status: "SCAN_FAILED", signature: null, detail: "AV_TIMEOUT" }));
    sock.on("error", (err) => finish({ status: "SCAN_FAILED", signature: null, detail: err.message.slice(0, 80) }));

    sock.on("connect", () => {
      sock.write(Buffer.from("zINSTREAM\0", "ascii"));
      for (let off = 0; off < buffer.length; off += CHUNK_SIZE) {
        const slice = buffer.subarray(off, Math.min(buffer.length, off + CHUNK_SIZE));
        const hdr = Buffer.allocUnsafe(4);
        hdr.writeUInt32BE(slice.length, 0);
        sock.write(hdr);
        sock.write(slice);
      }
      sock.write(Buffer.alloc(4, 0));
    });

    sock.on("data", (d) => chunks.push(d));
    sock.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").replace(/\0/g, "").trim();
      if (/^stream:\s*OK$/i.test(text)) {
        finish({ status: "CLEAN", signature: null, detail: "stream: OK" });
        return;
      }
      const found = /^stream:\s*(.+?)\s+FOUND$/i.exec(text);
      if (found) {
        finish({ status: "INFECTED", signature: found[1].trim(), detail: text.slice(0, 120) });
        return;
      }
      finish({ status: "SCAN_FAILED", signature: null, detail: text.slice(0, 120) || "AV_EMPTY_RESPONSE" });
    });
  });
}

export async function pingLocalClamd(cfg: AvScannerConfig): Promise<boolean> {
  if (!LOOPBACK_HOSTS.has(cfg.host.toLowerCase())) return false;
  return new Promise((resolve) => {
    const sock = net.connect({ host: cfg.host, port: cfg.port });
    let reply = "";
    const done = (ok: boolean) => {
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(Math.min(cfg.timeoutMs, 1500), () => done(false));
    sock.on("error", () => done(false));
    sock.on("connect", () => sock.write(Buffer.from("zPING\0", "ascii")));
    sock.on("data", (d) => {
      reply += d.toString("ascii");
      if (reply.includes("PONG")) done(true);
    });
    sock.on("end", () => done(reply.includes("PONG")));
  });
}
