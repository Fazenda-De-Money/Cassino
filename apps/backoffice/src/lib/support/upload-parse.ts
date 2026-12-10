import type { NextRequest } from "next/server";
import { z } from "zod";
import { ServiceError } from "@/lib/services/auth-service";

const JsonUploadSchema = z.object({
  fileName: z.string().min(1).max(160).default("upload.bin"),
  mimeType: z.string().min(3).max(100).optional(),
  dataBase64: z.string().min(4).max(8_000_000),
  width: z.number().int().min(32).max(1024).optional(),
  height: z.number().int().min(32).max(1024).optional(),
});

export async function extractUploadPayload(req: NextRequest): Promise<{
  fileName: string;
  declaredMime?: string;
  buffer: Buffer;
  width?: number;
  height?: number;
}> {
  const ct = (req.headers.get("content-type") ?? "").toLowerCase();
  if (ct.includes("multipart/form-data")) {
    const form = await req.formData();
    const entry = form.get("file");
    if (!entry || typeof entry === "string") {
      throw new ServiceError(400, "MISSING_FILE", "Arquivo obrigatório no campo 'file'.");
    }
    const ab = await entry.arrayBuffer();
    return {
      fileName: entry.name || "anexo",
      declaredMime: entry.type || undefined,
      buffer: Buffer.from(ab),
    };
  }
  const raw = await req.json();
  const parsed = JsonUploadSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ServiceError(400, "INVALID_UPLOAD_PAYLOAD", "Payload de upload inválido.");
  }
  const cleanB64 = parsed.data.dataBase64.replace(/^data:[^;]+;base64,/, "");
  return {
    fileName: parsed.data.fileName,
    declaredMime: parsed.data.mimeType,
    buffer: Buffer.from(cleanB64, "base64"),
    width: parsed.data.width,
    height: parsed.data.height,
  };
}
