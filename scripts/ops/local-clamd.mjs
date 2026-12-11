#!/usr/bin/env node
// Daemon local compatível com protocolo ClamAV clamd (zPING\0 e zINSTREAM\0) em loopback exclusivo.
// Detecta assinatura padrão de teste EICAR (sem uso de malware real).
import net from "node:net";

const HOST = "127.0.0.1";
const PORT = Number(process.env.LOCAL_CLAMD_PORT ?? 18687);
const MAX_STREAM_BYTES = Number(process.env.LOCAL_CLAMD_MAX_BYTES ?? 6 * 1024 * 1024);
const EICAR = Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*", "ascii");

const server = net.createServer((sock) => {
  let buf = Buffer.alloc(0);
  let mode = null; // "INSTREAM"
  const parts = [];
  let total = 0;

  sock.on("error", () => {});
  sock.on("data", async (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    if (!mode) {
      if (buf.subarray(0, 6).equals(Buffer.from("zPING\0", "ascii"))) {
        sock.end("PONG\0");
        return;
      }
      if (buf.subarray(0, 10).equals(Buffer.from("zINSTREAM\0", "ascii"))) {
        mode = "INSTREAM";
        buf = buf.subarray(10);
      } else if (buf.length > 32) {
        sock.end("UNKNOWN COMMAND\0");
        return;
      }
    }
    while (mode === "INSTREAM" && buf.length >= 4) {
      const len = buf.readUInt32BE(0);
      if (len === 0) {
        const delayMs = Number(process.env.LOCAL_CLAMD_DELAY_MS ?? 0);
        if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
        const payload = Buffer.concat(parts);
        if (payload.includes(EICAR)) {
          sock.end("stream: Eicar-Signature FOUND\0");
        } else {
          sock.end("stream: OK\0");
        }
        return;
      }
      if (total + len > MAX_STREAM_BYTES) {
        sock.end("INSTREAM size limit exceeded. ERROR\0");
        return;
      }
      if (buf.length < 4 + len) break;
      parts.push(buf.subarray(4, 4 + len));
      total += len;
      buf = buf.subarray(4 + len);
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(JSON.stringify({ ok: true, clamd: `${HOST}:${PORT}` }));
});
