import net from "node:net";
import { BRAND } from "@/config/brand";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const HEADER_SAFE_RE = /[\r\n]/g;

export interface LocalSmtpConfig {
  host: string;
  port: number;
  from: string;
  timeoutMs: number;
}

export function resolveLocalSmtpConfig(env: NodeJS.ProcessEnv = process.env): LocalSmtpConfig | null {
  const host = (env.IGC_SMTP_HOST ?? "").trim();
  const rawPort = (env.IGC_SMTP_PORT ?? "").trim();
  if (!host || !rawPort) return null;
  if (!LOOPBACK_HOSTS.has(host.toLowerCase())) {
    throw new Error("SMTP_NON_LOOPBACK_FORBIDDEN");
  }
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_INVALID_PORT");
  }
  const from = (env.IGC_SMTP_FROM ?? "no-reply@nobrebet.local").replace(HEADER_SAFE_RE, "").trim();
  const timeoutMs = Math.min(10_000, Math.max(300, Number(env.IGC_SMTP_TIMEOUT_MS ?? 3000) || 3000));
  return { host, port, from, timeoutMs };
}

function sanitizeHeader(v: string): string {
  return v.replace(HEADER_SAFE_RE, " ").trim();
}

function escapeDotStuffing(body: string): string {
  return body
    .replace(/\r?\n/g, "\r\n")
    .split("\r\n")
    .map((line) => (line.startsWith(".") ? `.${line}` : line))
    .join("\r\n");
}

/**
 * Cliente SMTP RFC 5321 estritamente loopback (compatível com Mailpit local).
 * Sem dependências externas, sem TLS externo e sem envio fora de 127.0.0.1/localhost/::1.
 */
export async function sendLocalSmtpMail(
  cfg: LocalSmtpConfig,
  msg: { to: string; subject: string; text: string },
): Promise<void> {
  if (!LOOPBACK_HOSTS.has(cfg.host.toLowerCase())) {
    throw new Error("SMTP_NON_LOOPBACK_FORBIDDEN");
  }
  const to = sanitizeHeader(msg.to);
  const subject = sanitizeHeader(msg.subject);
  const from = sanitizeHeader(cfg.from);
  const rawMessage = [
    `From: ${BRAND.name} Local <${from}>`,
    `To: <${to}>`,
    `Subject: ${subject}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    escapeDotStuffing(msg.text),
    "",
  ].join("\r\n");

  await new Promise<void>((resolve, reject) => {
    const sock = net.connect({ host: cfg.host, port: cfg.port });
    let buffer = "";
    let step = 0;
    let settled = false;

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      if (err) reject(err);
      else resolve();
    };

    sock.setTimeout(cfg.timeoutMs, () => finish(new Error("SMTP_TIMEOUT")));
    sock.on("error", (err) => finish(err));
    sock.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\r\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!/^\d{3} /.test(line)) continue;
        const code = Number(line.slice(0, 3));
        if (step === 0 && code === 220) {
          step = 1;
          sock.write("EHLO localhost\r\n");
        } else if (step === 1 && code === 250) {
          step = 2;
          sock.write(`MAIL FROM:<${from}>\r\n`);
        } else if (step === 2 && code === 250) {
          step = 3;
          sock.write(`RCPT TO:<${to}>\r\n`);
        } else if (step === 3 && (code === 250 || code === 251)) {
          step = 4;
          sock.write("DATA\r\n");
        } else if (step === 4 && code === 354) {
          step = 5;
          sock.write(`${rawMessage}\r\n.\r\n`);
        } else if (step === 5 && code === 250) {
          step = 6;
          sock.write("QUIT\r\n");
          finish();
        } else {
          finish(new Error(`SMTP_UNEXPECTED_${code}`));
        }
      }
    });
  });
}
