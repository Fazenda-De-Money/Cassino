import "server-only";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { requireAuthenticatedPlayer, requirePlayerGameAccess } from "@/lib/server/auth-session";
import { getPlayerServerConfig } from "@/lib/server/config";
import { forwardToPam, jsonPlayerError, translateBrowserCookiesForPam } from "@/lib/server/pam-proxy";

const MAX_AVATAR_INPUT_BYTES = 2 * 1024 * 1024;
const MAX_ATTACHMENT_INPUT_BYTES = 5 * 1024 * 1024;

function sanitizeFileName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 90);
  return cleaned || "anexo";
}

function isDangerousHead(buf: Buffer): boolean {
  if (buf.length < 4) return true;
  const headText = buf.subarray(0, Math.min(buf.length, 512)).toString("utf8").trimStart().toLowerCase();
  return (
    (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) ||
    (buf[0] === 0x4d && buf[1] === 0x5a) ||
    (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) ||
    headText.startsWith("<svg") ||
    headText.startsWith("<?xml") ||
    headText.startsWith("<!doctype") ||
    headText.startsWith("<html") ||
    headText.startsWith("<script") ||
    headText.startsWith("#!")
  );
}

async function readIncomingBinary(req: NextRequest, maxBytes: number): Promise<
  | { ok: true; fileName: string; mimeType: string; buffer: Buffer }
  | { ok: false; response: NextResponse }
> {
  const ct = (req.headers.get("content-type") ?? "").toLowerCase();
  if (ct.includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    const entry = form?.get("file");
    if (!entry || typeof entry === "string") {
      return { ok: false, response: jsonPlayerError(400, "MISSING_FILE", "Envie o arquivo no campo 'file'.") };
    }
    const buf = Buffer.from(await entry.arrayBuffer());
    if (buf.length === 0 || buf.length > maxBytes) {
      return { ok: false, response: jsonPlayerError(413, "INVALID_FILE_SIZE", "Tamanho de arquivo inválido ou acima do limite.") };
    }
    if (entry.type?.includes("svg") || isDangerousHead(buf)) {
      return { ok: false, response: jsonPlayerError(400, "UNSUPPORTED_FILE_TYPE", "Tipo de arquivo não autorizado.") };
    }
    return { ok: true, fileName: sanitizeFileName(entry.name || "anexo"), mimeType: entry.type || "", buffer: buf };
  }

  const parsed = await req.json().catch(() => null) as { fileName?: string; mimeType?: string; dataBase64?: string } | null;
  if (!parsed?.dataBase64 || typeof parsed.dataBase64 !== "string") {
    return { ok: false, response: jsonPlayerError(400, "INVALID_UPLOAD_PAYLOAD", "Payload de upload inválido.") };
  }
  const b64 = parsed.dataBase64.replace(/^data:[^;]+;base64,/, "");
  const buf = Buffer.from(b64, "base64");
  if (buf.length === 0 || buf.length > maxBytes) {
    return { ok: false, response: jsonPlayerError(413, "INVALID_FILE_SIZE", "Tamanho de arquivo inválido ou acima do limite.") };
  }
  if (parsed.mimeType?.includes("svg") || isDangerousHead(buf)) {
    return { ok: false, response: jsonPlayerError(400, "UNSUPPORTED_FILE_TYPE", "Tipo de arquivo não autorizado.") };
  }
  return {
    ok: true,
    fileName: sanitizeFileName(parsed.fileName ?? "upload"),
    mimeType: parsed.mimeType ?? "",
    buffer: buf,
  };
}

export async function handleAvatarUploadBff(req: NextRequest): Promise<NextResponse> {
  const auth = await requirePlayerGameAccess(req, { mutating: true });
  if (!auth.ok) return auth.response;
  const incoming = await readIncomingBinary(req, MAX_AVATAR_INPUT_BYTES);
  if (!incoming.ok) return incoming.response;

  let cleanWebp: Buffer;
  try {
    const meta = await sharp(incoming.buffer).metadata();
    if (!meta.format || !["png", "jpeg", "webp"].includes(meta.format)) {
      return jsonPlayerError(400, "INVALID_AVATAR_FORMAT", "Apenas PNG, JPEG ou WebP válidos são aceitos.");
    }
    cleanWebp = await sharp(incoming.buffer)
      .rotate()
      .resize(256, 256, { fit: "cover" })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    return jsonPlayerError(400, "INVALID_IMAGE_DATA", "Não foi possível processar a imagem enviada.");
  }

  const payload = JSON.stringify({
    fileName: "avatar.webp",
    mimeType: "image/webp",
    dataBase64: cleanWebp.toString("base64"),
    width: 256,
    height: 256,
  });
  return (await forwardToPam(req, "/api/v1/pam/avatar", { method: "PUT", bodyText: payload })).response;
}

export async function handleAttachmentUploadBff(req: NextRequest, ticketId: string): Promise<NextResponse> {
  const auth = await requirePlayerGameAccess(req, { mutating: true });
  if (!auth.ok) return auth.response;
  const incoming = await readIncomingBinary(req, MAX_ATTACHMENT_INPUT_BYTES);
  if (!incoming.ok) return incoming.response;

  const isPdf = incoming.buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  let forwardName = incoming.fileName;
  let forwardMime = "application/pdf";
  let forwardBuffer = incoming.buffer;

  if (!isPdf) {
    try {
      const meta = await sharp(incoming.buffer).metadata();
      if (!meta.format || !["png", "jpeg", "webp"].includes(meta.format)) {
        return jsonPlayerError(400, "UNSUPPORTED_FILE_TYPE", "Envie apenas PNG, JPEG, WebP ou PDF seguro.");
      }
      forwardBuffer = await sharp(incoming.buffer)
        .rotate()
        .resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer();
      forwardName = `${incoming.fileName.replace(/\.[^.]+$/, "")}.webp`;
      forwardMime = "image/webp";
    } catch {
      return jsonPlayerError(400, "INVALID_IMAGE_DATA", "Imagem corrompida ou não suportada.");
    }
  }

  const payload = JSON.stringify({
    fileName: forwardName,
    mimeType: forwardMime,
    dataBase64: forwardBuffer.toString("base64"),
  });
  return (
    await forwardToPam(req, `/api/v1/pam/support/tickets/${encodeURIComponent(ticketId)}/attachments`, {
      method: "POST",
      bodyText: payload,
    })
  ).response;
}

export async function proxyBinaryFromPam(req: NextRequest, pamPath: string): Promise<NextResponse> {
  const auth = await requireAuthenticatedPlayer(req);
  if (!auth.ok) return auth.response;
  const cfg = getPlayerServerConfig();
  if (cfg.pamConfigError || !cfg.pamInternalBffSecret) {
    return jsonPlayerError(503, "PAM_MISCONFIGURED", cfg.pamConfigError ?? "PAM_INTERNAL_BFF_SECRET ausente.");
  }

  const headers: Record<string, string> = {
    "x-corezero-internal-client": "player-bff",
    "x-corezero-internal-auth": cfg.pamInternalBffSecret,
  };
  const cookie = translateBrowserCookiesForPam(req.headers.get("cookie"));
  if (cookie) headers.cookie = cookie;

  let upstream: Response;
  try {
    upstream = await fetch(`${cfg.pamBaseUrl}${pamPath}`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
  } catch {
    return jsonPlayerError(503, "PAM_UNAVAILABLE", "Serviço PAM indisponível.");
  }

  if (!upstream.ok) {
    const errText = await upstream.text().catch(() => "");
    return new NextResponse(errText, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json", "Cache-Control": "no-store" },
    });
  }

  const bytes = await upstream.arrayBuffer();
  const outHeaders: Record<string, string> = {
    "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": upstream.headers.get("cache-control") ?? "private, no-store",
  };
  const disp = upstream.headers.get("content-disposition");
  if (disp) outHeaders["Content-Disposition"] = disp;
  const scanStatus = upstream.headers.get("x-scan-status");
  if (scanStatus) outHeaders["X-Scan-Status"] = scanStatus;
  return new NextResponse(new Uint8Array(bytes), { status: 200, headers: outHeaders });
}
