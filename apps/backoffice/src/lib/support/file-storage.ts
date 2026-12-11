import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveDbPath } from "@/db/connection";
import { ServiceError } from "@/lib/services/auth-service";

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const SCAN_STATUS_UNSCANNED = "UNSCANNED_NO_LOCAL_AV";
export const SCAN_STATUS_PENDING = "PENDING_SCAN";
export const SCAN_STATUS_SCANNING = "SCANNING";
export const SCAN_STATUS_CLEAN = "CLEAN";
export const SCAN_STATUS_INFECTED = "INFECTED";
export const SCAN_STATUS_FAILED = "SCAN_FAILED";

export const QUARANTINE_PENDING = "QUARANTINE_PENDING_SCAN";
export const QUARANTINE_QUARANTINED = "QUARANTINED";
export const ATTACHMENT_RELEASED = "RELEASED";

export type AllowedImageMime = "image/png" | "image/jpeg" | "image/webp";
export type AllowedAttachmentMime = AllowedImageMime | "application/pdf";

const EXT_BY_MIME: Record<AllowedAttachmentMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const STORAGE_KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|pdf)$/;

export function resolveStorageRoot(): string {
  const configured = process.env.IGC_STORAGE_DIR?.trim();
  const baseDir = configured
    ? path.resolve(configured)
    : resolveDbPath() === ":memory:"
      ? path.join(os.tmpdir(), `core-zero-storage-${process.pid}`)
      : path.join(path.dirname(resolveDbPath()), "player-services-storage");
  if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true, mode: 0o700 });
  }
  try {
    fs.chmodSync(baseDir, 0o700);
  } catch {
    // ignore virtual fs chmod limitations
  }
  return baseDir;
}

function sniffMagicBytes(buf: Buffer): AllowedAttachmentMime | null {
  if (buf.length < 12) return null;
  // Reject executable & text script signatures immediately (ELF, PE/MZ, ZIP, SVG/XML/HTML, shebang)
  const headText = buf.subarray(0, Math.min(buf.length, 512)).toString("utf8").trimStart().toLowerCase();
  if (
    (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) ||
    (buf[0] === 0x4d && buf[1] === 0x5a) ||
    (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) ||
    headText.startsWith("<svg") ||
    headText.startsWith("<?xml") ||
    headText.startsWith("<!doctype") ||
    headText.startsWith("<html") ||
    headText.startsWith("<script") ||
    headText.startsWith("#!")
  ) {
    return null;
  }
  // PNG
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return "image/png";
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  // WEBP
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  // PDF
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    const rawPdf = buf.toString("latin1");
    if (/\/(JavaScript|JS|Launch|OpenAction|AA|RichMedia|EmbeddedFile)\b/i.test(rawPdf)) {
      throw new ServiceError(400, "UNSAFE_PDF_ACTIVE_CONTENT", "PDF contendo scripts ou ações automáticas não é permitido.");
    }
    return "application/pdf";
  }
  return null;
}

export function sanitizeOriginalFileName(rawName: string): string {
  const base = path.basename(rawName || "arquivo").replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, "_");
  const trimmed = base.trim().slice(0, 100);
  return trimmed.length > 0 ? trimmed : "anexo";
}

export function validateStoredUpload(
  buf: Buffer,
  opts: { allowPdf: boolean; maxBytes: number; declaredMime?: string },
): { mimeType: AllowedAttachmentMime; ext: string; sha256: string } {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    throw new ServiceError(400, "EMPTY_FILE", "Arquivo vazio não é permitido.");
  }
  if (buf.length > opts.maxBytes) {
    throw new ServiceError(413, "FILE_TOO_LARGE", "O arquivo excede o tamanho máximo permitido.");
  }
  const detected = sniffMagicBytes(buf);
  if (!detected) {
    throw new ServiceError(400, "UNSUPPORTED_FILE_TYPE", "Tipo real do arquivo não autorizado (use PNG, JPEG, WebP ou PDF seguro).");
  }
  if (!opts.allowPdf && detected === "application/pdf") {
    throw new ServiceError(400, "INVALID_AVATAR_FORMAT", "Avatares aceitam apenas imagens PNG, JPEG ou WebP.");
  }
  if (opts.declaredMime && opts.declaredMime.includes("svg")) {
    throw new ServiceError(400, "SVG_FORBIDDEN", "Arquivos SVG não são permitidos por segurança.");
  }
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  return { mimeType: detected, ext: EXT_BY_MIME[detected], sha256 };
}

export function savePrivateFile(buf: Buffer, ext: string): string {
  const storageKey = `${crypto.randomUUID()}.${ext}`;
  if (!STORAGE_KEY_RE.test(storageKey)) {
    throw new ServiceError(500, "STORAGE_KEY_INVALID", "Falha ao gerar chave de armazenamento.");
  }
  const root = resolveStorageRoot();
  const target = path.resolve(root, storageKey);
  if (!target.startsWith(`${root}${path.sep}`)) {
    throw new ServiceError(400, "INVALID_STORAGE_PATH", "Caminho de armazenamento inválido.");
  }
  fs.writeFileSync(target, buf, { mode: 0o600 });
  return storageKey;
}

export function readPrivateFile(storageKey: string): Buffer {
  if (!STORAGE_KEY_RE.test(storageKey)) {
    throw new ServiceError(400, "INVALID_STORAGE_KEY", "Identificador de arquivo inválido.");
  }
  const root = resolveStorageRoot();
  const target = path.resolve(root, storageKey);
  if (!target.startsWith(`${root}${path.sep}`) || !fs.existsSync(target)) {
    throw new ServiceError(404, "FILE_NOT_FOUND", "Arquivo não encontrado no armazenamento privado.");
  }
  return fs.readFileSync(target);
}

export function deletePrivateFile(storageKey: string): void {
  if (!STORAGE_KEY_RE.test(storageKey)) return;
  const root = resolveStorageRoot();
  const target = path.resolve(root, storageKey);
  if (target.startsWith(`${root}${path.sep}`) && fs.existsSync(target)) {
    fs.rmSync(target, { force: true });
  }
}
