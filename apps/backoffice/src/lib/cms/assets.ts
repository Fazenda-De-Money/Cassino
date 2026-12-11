import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import sharp from "sharp";
import { runInTransaction } from "@/db/connection";
import { logAuditEvent } from "@/lib/security/audit";
import { ServiceError } from "@/lib/services/auth-service";
import type { AuthenticatedActor } from "@/lib/types";
import type { ContentType } from "./model";

export const ASSET_ROLES = {
  banner_desktop: { minW: 1280, minH: 320, ratio: [2.8, 4.0], widths: [1280, 1920] },
  banner_mobile: { minW: 390, minH: 220, ratio: [1.0, 1.8], widths: [390, 768] },
  cover: { minW: 480, minH: 480, ratio: [0.5, 1.2], widths: [240, 480] },
} as const;
export type AssetRole = keyof typeof ASSET_ROLES;

export const MAX_ASSET_BYTES = 2 * 1024 * 1024;
const MAX_ASSETS_TOTAL = 300;
const MAX_UPLOADS_PER_ACTOR_PER_DAY = 40;
export const ORPHAN_GRACE_DAYS = 7;

const FORMATS = {
  "image/png": { sharp: "png", ext: [".png"], magic: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/jpeg": { sharp: "jpeg", ext: [".jpg", ".jpeg"], magic: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/webp": { sharp: "webp", ext: [".webp"], magic: (b: Buffer) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" },
} as const;
type Mime = keyof typeof FORMATS;

const EXECUTABLE_NAME_RE = /\.(php\d?|phtml|js|mjs|cjs|exe|dll|sh|bash|bat|cmd|ps1|py|rb|pl|jar|html?|svg|xml|wasm|so)(\.|$)/i;
const PROPRIETARY_RE = /pg[\s_-]?soft|pocket\s*games/i;

export interface AssetVariant {
  width: number;
  height: number;
  bytes: number;
  sha256: string;
}

export interface CmsAssetRow {
  id: string;
  role: AssetRole;
  original_sha256: string;
  mime_in: Mime;
  width: number;
  height: number;
  bytes_in: number;
  original_name: string;
  provenance: string;
  license_ref: string | null;
  had_metadata: number;
  uploaded_by: string;
  created_at: string;
  variants_json: string;
}

export function ensureCmsAssetSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cms_assets (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      original_sha256 TEXT NOT NULL UNIQUE,
      mime_in TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      bytes_in INTEGER NOT NULL,
      original_name TEXT NOT NULL,
      provenance TEXT NOT NULL,
      license_ref TEXT,
      had_metadata INTEGER NOT NULL,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      variants_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_cms_assets_uploader ON cms_assets(uploaded_by, created_at);
    CREATE TABLE IF NOT EXISTS cms_asset_revocations (
      asset_id TEXT PRIMARY KEY REFERENCES cms_assets(id),
      reason TEXT NOT NULL CHECK (reason IN ('SECURITY','PRIVACY','LICENSE')),
      justification TEXT NOT NULL,
      revoked_by TEXT NOT NULL,
      revoked_at TEXT NOT NULL
    );
  `);
}

/**
 * Revogação (INTEGRATION-03): diferente do arquivamento editorial, que só tira a imagem do conteúdo publicado,
 * a revogação por segurança, privacidade ou licença desliga a imagem na origem para sempre, para qualquer conteúdo,
 * e impede reuso. Arquivo e histórico são preservados (sem apagar evidência). Caches já entregues expiram pelo
 * Cache-Control curto do Player; não há como apagar retroativamente cópias em navegadores.
 */
export const REVOCATION_REASONS = ["SECURITY", "PRIVACY", "LICENSE"] as const;
export type RevocationReason = (typeof REVOCATION_REASONS)[number];

export function revokedAssetIds(db: DatabaseSync): Set<string> {
  ensureCmsAssetSchema(db);
  return new Set((db.prepare("SELECT asset_id FROM cms_asset_revocations").all() as { asset_id: string }[]).map((r) => r.asset_id));
}

export function revokeAsset(
  db: DatabaseSync,
  ctx: { actor: AuthenticatedActor; ipHash: string },
  id: string,
  reason: RevocationReason,
  justification: string,
) {
  ensureCmsAssetSchema(db);
  if (!getAsset(db, id)) throw new ServiceError(404, "CMS_ASSET_NOT_FOUND", "Imagem não encontrada.");
  if (revokedAssetIds(db).has(id)) throw new ServiceError(409, "CMS_ASSET_ALREADY_REVOKED", "Imagem já revogada.");
  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare("INSERT INTO cms_asset_revocations (asset_id, reason, justification, revoked_by, revoked_at) VALUES (?, ?, ?, ?, ?)").run(id, reason, justification, ctx.actor.id, now);
    logAuditEvent(db, {
      actorId: ctx.actor.id,
      actorRole: ctx.actor.role,
      sessionId: ctx.actor.sessionId,
      action: "CMS_ASSET_REVOKED",
      resourceType: "cms_asset",
      resourceId: id,
      outcome: "SUCCESS",
      justification,
      ipHash: ctx.ipHash,
      after: { reason },
    });
  });
  return { assetId: id, reason, revokedAt: now };
}

/** Fora da raiz pública: os arquivos só saem pelos endpoints autenticados/internos, nunca por `public/`. */
export function assetDir(): string {
  const dbPath = process.env.IGC_DB_PATH || path.join(process.cwd(), "data", "igaming-core-pam.db");
  return process.env.IGC_CMS_ASSET_DIR || path.join(path.dirname(path.resolve(dbPath)), "cms-assets");
}

export function variantFile(sha256: string): string {
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new ServiceError(400, "CMS_INVALID_ASSET_REF", "Referência inválida.");
  return path.join(assetDir(), `${sha256}.webp`);
}

function reject(code: string, message: string): never {
  throw new ServiceError(400, code, message);
}

export interface UploadInput {
  role: AssetRole;
  declaredMime: string;
  originalName: string;
  provenance: "own-production" | "licensed";
  licenseRef?: string | null;
  bytes: Buffer;
}

export async function ingestAsset(db: DatabaseSync, actorId: string, input: UploadInput): Promise<{ asset: CmsAssetRow; deduplicated: boolean }> {
  const spec = ASSET_ROLES[input.role];
  if (!spec) reject("CMS_ASSET_ROLE", "Tipo de imagem inválido.");
  const buf = input.bytes;
  if (buf.length < 1024 || buf.length > MAX_ASSET_BYTES) reject("CMS_ASSET_SIZE", "Arquivo deve ter entre 1 KB e 2 MB.");

  const name = path.basename(input.originalName || "");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(name) || EXECUTABLE_NAME_RE.test(name)) reject("CMS_ASSET_NAME", "Nome de arquivo inválido.");
  if (PROPRIETARY_RE.test(name) || PROPRIETARY_RE.test(input.licenseRef ?? "")) reject("CMS_ASSET_PROPRIETARY", "Assets de terceiros em quarentena (PG Soft) não são aceitos.");

  const detected = (Object.keys(FORMATS) as Mime[]).find((m) => FORMATS[m].magic(buf));
  if (!detected) reject("CMS_ASSET_FORMAT", "Formato não suportado: apenas PNG, JPEG ou WebP (verificado pelo conteúdo).");
  if (input.declaredMime !== detected) reject("CMS_ASSET_MIME_MISMATCH", "MIME declarado não corresponde ao conteúdo do arquivo.");
  if (!FORMATS[detected].ext.some((e) => name.toLowerCase().endsWith(e))) reject("CMS_ASSET_EXTENSION", "Extensão não corresponde ao formato.");

  if (input.provenance !== "own-production" && input.provenance !== "licensed") reject("CMS_ASSET_PROVENANCE", "Proveniência obrigatória.");
  const licenseRef = input.licenseRef?.trim() || null;
  if (input.provenance === "licensed" && !/^LIC-[A-Z0-9-]{4,40}$/.test(licenseRef ?? "")) reject("CMS_ASSET_LICENSE", "Imagem licenciada exige referência LIC-....");
  if (input.role === "cover" && input.provenance !== "licensed") reject("CMS_ASSET_LICENSE", "Capas exigem licença verificada.");

  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(buf, { limitInputPixels: 6000 * 6000 }).metadata();
  } catch {
    reject("CMS_ASSET_CORRUPT", "Imagem corrompida ou ilegível.");
  }
  if (meta.format !== FORMATS[detected].sharp || (meta.pages ?? 1) > 1) reject("CMS_ASSET_FORMAT", "Imagem animada ou formato divergente.");
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  const ratio = width / Math.max(1, height);
  if (width < spec.minW || height < spec.minH) reject("CMS_ASSET_RESOLUTION", `Resolução mínima ${spec.minW}×${spec.minH} px.`);
  if (ratio < spec.ratio[0] || ratio > spec.ratio[1]) reject("CMS_ASSET_RATIO", `Proporção deve ficar entre ${spec.ratio[0]}:1 e ${spec.ratio[1]}:1.`);

  const originalSha = crypto.createHash("sha256").update(buf).digest("hex");
  const existing = db.prepare("SELECT * FROM cms_assets WHERE original_sha256 = ?").get(originalSha) as CmsAssetRow | undefined;
  if (existing) return { asset: existing, deduplicated: true };

  const total = (db.prepare("SELECT COUNT(*) AS n FROM cms_assets").get() as { n: number }).n;
  if (total >= MAX_ASSETS_TOTAL) reject("CMS_ASSET_QUOTA", "Limite de arquivos atingido; limpe órfãos antes de enviar novos.");
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const mine = (db.prepare("SELECT COUNT(*) AS n FROM cms_assets WHERE uploaded_by = ? AND created_at > ?").get(actorId, since) as { n: number }).n;
  if (mine >= MAX_UPLOADS_PER_ACTOR_PER_DAY) reject("CMS_ASSET_RATE", "Limite diário de envios atingido.");

  // Re-encode: remove EXIF/ICC/XMP (sharp não copia metadados por padrão) e gera variantes WebP sem upscaling.
  fs.mkdirSync(assetDir(), { recursive: true, mode: 0o700 });
  const variants: AssetVariant[] = [];
  for (const w of spec.widths.filter((vw) => vw <= width)) {
    const out = await sharp(buf).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 84, effort: 5 }).toBuffer({ resolveWithObject: true });
    const sha = crypto.createHash("sha256").update(out.data).digest("hex");
    fs.writeFileSync(variantFile(sha), out.data, { mode: 0o600 });
    variants.push({ width: out.info.width, height: out.info.height, bytes: out.data.length, sha256: sha });
  }

  const row: CmsAssetRow = {
    id: `cma_${crypto.randomUUID().replaceAll("-", "")}`,
    role: input.role,
    original_sha256: originalSha,
    mime_in: detected,
    width,
    height,
    bytes_in: buf.length,
    original_name: name,
    provenance: input.provenance,
    license_ref: licenseRef,
    had_metadata: meta.exif || meta.icc || meta.xmp || meta.iptc ? 1 : 0,
    uploaded_by: actorId,
    created_at: new Date().toISOString(),
    variants_json: JSON.stringify(variants),
  };
  db.prepare(
    `INSERT INTO cms_assets (id, role, original_sha256, mime_in, width, height, bytes_in, original_name, provenance, license_ref,
       had_metadata, uploaded_by, created_at, variants_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(row.id, row.role, row.original_sha256, row.mime_in, row.width, row.height, row.bytes_in, row.original_name,
    row.provenance, row.license_ref, row.had_metadata, row.uploaded_by, row.created_at, row.variants_json);
  return { asset: row, deduplicated: false };
}

const ROLE_BY_FIELD: Record<string, AssetRole> = { desktopAssetId: "banner_desktop", mobileAssetId: "banner_mobile", assetId: "cover" };

export function assertAssetsUsable(db: DatabaseSync, type: ContentType, payload: Record<string, unknown>): void {
  if (type !== "banner" && type !== "cover") return;
  for (const [field, role] of Object.entries(ROLE_BY_FIELD)) {
    const id = payload[field];
    if (typeof id !== "string") continue;
    const row = db.prepare("SELECT role FROM cms_assets WHERE id = ?").get(id) as { role: string } | undefined;
    if (!row) throw new ServiceError(400, "CMS_ASSET_NOT_FOUND", `Imagem ${field} inexistente.`);
    if (revokedAssetIds(db).has(id)) throw new ServiceError(400, "CMS_ASSET_REVOKED", `Imagem ${field} revogada (segurança, privacidade ou licença).`);
    if (row.role !== role) throw new ServiceError(400, "CMS_ASSET_ROLE_MISMATCH", `Imagem ${field} deve ser do tipo ${role}.`);
  }
}

export function getAsset(db: DatabaseSync, id: string): CmsAssetRow | undefined {
  return db.prepare("SELECT * FROM cms_assets WHERE id = ?").get(id) as CmsAssetRow | undefined;
}

export function listAssets(db: DatabaseSync, limit = 100, offset = 0) {
  return db.prepare("SELECT * FROM cms_assets ORDER BY created_at DESC LIMIT ? OFFSET ?").all(Math.min(limit, 100), Math.max(0, offset)) as unknown as CmsAssetRow[];
}

/** Órfão = não referenciado por nenhuma versão (de qualquer status) e mais velho que a carência. Histórico nunca perde imagem. */
export function listOrphanAssets(db: DatabaseSync, at = new Date()): CmsAssetRow[] {
  const cutoff = new Date(at.getTime() - ORPHAN_GRACE_DAYS * 86_400_000).toISOString();
  const payloads = (db.prepare("SELECT payload_json FROM cms_versions").all() as { payload_json: string }[]).map((r) => r.payload_json).join("\n");
  const revoked = revokedAssetIds(db); // revogada é evidência: nunca é expurgada como órfã
  return (db.prepare("SELECT * FROM cms_assets WHERE created_at < ?").all(cutoff) as unknown as CmsAssetRow[]).filter((a) => !payloads.includes(a.id) && !revoked.has(a.id));
}

export function purgeOrphanAssets(db: DatabaseSync, at = new Date()): string[] {
  const orphans = listOrphanAssets(db, at);
  for (const a of orphans) {
    for (const v of JSON.parse(a.variants_json) as AssetVariant[]) fs.rmSync(variantFile(v.sha256), { force: true });
    db.prepare("DELETE FROM cms_assets WHERE id = ?").run(a.id);
  }
  return orphans.map((a) => a.id);
}

export function pickVariant(asset: CmsAssetRow, width: number): AssetVariant | undefined {
  const vs = JSON.parse(asset.variants_json) as AssetVariant[];
  return vs.find((v) => v.width === width) ?? undefined;
}
