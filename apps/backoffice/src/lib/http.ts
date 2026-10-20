import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { ServiceError } from "@/lib/services/auth-service";
import { jsonError } from "@/lib/security/guard";

export async function parseJsonBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ServiceError(400, "INVALID_JSON", "Corpo JSON inválido.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ServiceError(400, "VALIDATION_ERROR", "Dados de entrada inválidos.", {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  return parsed.data;
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ServiceError) {
    const res = jsonError(err.status, err.code, err.message, err.extra);
    if (err.status === 429 && typeof err.extra?.retryAfterSeconds === "number") {
      res.headers.set("Retry-After", String(err.extra.retryAfterSeconds));
    }
    return res;
  }
  if (err instanceof ZodError) {
    return jsonError(400, "VALIDATION_ERROR", "Payload inválido.");
  }
  if (err instanceof Error && err.message.startsWith("UNSAFE_INPUT_")) {
    return jsonError(400, "UNSAFE_INPUT", "Conteúdo não permitido detectado nos dados enviados.");
  }
  return jsonError(500, "INTERNAL_ERROR", "Erro interno ao processar operação.");
}
