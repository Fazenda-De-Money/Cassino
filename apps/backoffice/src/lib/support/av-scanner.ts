import net from "node:net";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const CHUNK_SIZE = 32 * 1024;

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
