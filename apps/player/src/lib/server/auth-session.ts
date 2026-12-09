import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  forwardToPam,
  hasValidDoubleSubmitCsrf,
  jsonPlayerError,
  verifyBrowserSameOrigin,
} from "./pam-proxy";

export const PamActorSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  syntheticHandle: z.string().min(1),
  displayName: z.string().min(1),
  role: z.string().min(1),
  status: z.string().min(1),
  mfaEnabled: z.boolean().optional(),
  sessionId: z.string().min(1),
});

export type PamActor = z.infer<typeof PamActorSchema>;

export async function requireAuthenticatedPlayer(
  req: NextRequest,
  opts?: { requestedOwnerId?: string | null },
): Promise<{ ok: true; actor: PamActor } | { ok: false; response: NextResponse }> {
  const meResult = await forwardToPam(req, "/api/v1/auth/me", {
    method: "GET",
    requireSameOrigin: false,
  });
  if (!meResult.ok) {
    return { ok: false, response: meResult.response };
  }

  const envelope = z.object({ actor: PamActorSchema }).safeParse(meResult.data);
  if (!envelope.success) {
    return {
      ok: false,
      response: jsonPlayerError(502, "UPSTREAM_INVALID_RESPONSE", "Payload de sessão do PAM inválido."),
    };
  }

  const actor = envelope.data.actor;
  if (actor.role !== "PLAYER") {
    return {
      ok: false,
      response: jsonPlayerError(
        403,
        "ADMIN_ROLE_FORBIDDEN_IN_PLAYER",
        "Contas administrativas devem acessar exclusivamente admin.localhost:3310.",
      ),
    };
  }

  if (actor.status !== "ACTIVE") {
    return {
      ok: false,
      response: jsonPlayerError(403, "ACCOUNT_NOT_ACTIVE", "Conta suspensa, autoexcluída ou encerrada."),
    };
  }

  if (opts?.requestedOwnerId && opts.requestedOwnerId !== actor.id) {
    return {
      ok: false,
      response: jsonPlayerError(403, "BOLA_DENIED", "Acesso negado ao recurso de outro participante."),
    };
  }

  return { ok: true, actor };
}

export async function forwardAuthenticatedPam(
  req: NextRequest,
  pamPath: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
): Promise<NextResponse> {
  const sp = req.nextUrl.searchParams;
  const requestedOwnerId = sp.get("userId") || sp.get("owner_id") || sp.get("ownerId") || undefined;
  const auth = await requireAuthenticatedPlayer(req, { requestedOwnerId });
  if (!auth.ok) return auth.response;
  return (await forwardToPam(req, pamPath, { method })).response;
}

export async function requirePlayerGameAccess(
  req: NextRequest,
  opts: { mutating: boolean },
): Promise<{ ok: true; actor: PamActor } | { ok: false; response: NextResponse }> {
  if (opts.mutating) {
    if (!verifyBrowserSameOrigin(req)) {
      return {
        ok: false,
        response: jsonPlayerError(403, "CSRF_ORIGIN_MISMATCH", "Origem de requisição não autorizada."),
      };
    }
    if (!hasValidDoubleSubmitCsrf(req)) {
      return {
        ok: false,
        response: jsonPlayerError(403, "CSRF_TOKEN_INVALIDO", "Token CSRF ausente ou inválido."),
      };
    }
  }
  return requireAuthenticatedPlayer(req);
}
