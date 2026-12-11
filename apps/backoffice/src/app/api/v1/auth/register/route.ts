import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { resolveRequestContext, setAuthCookies, verifySameOriginHeaders } from "@/lib/security/csrf";
import { getClientIpHash, getUserAgentInfo, jsonError } from "@/lib/security/guard";
import { registerPlayer } from "@/lib/services/auth-service";

const RegisterSchema = z
  .object({
    email: z.string().email().max(120),
    syntheticHandle: z
      .string()
      .min(3)
      .max(32)
      .regex(/^[a-zA-Z0-9_.-]+$/)
      .optional(),
    firstName: z.string().min(2).max(40).optional(),
    lastName: z.string().min(2).max(40).optional(),
    displayName: z.string().min(2).max(80).optional(),
    password: z.string().min(12).max(128),
    declaredBirthYear: z.number().int().min(1920).max(2025).optional(),
    regionCode: z.string().min(2).max(16).default("BR-LAB"),
  })
  .strict()
  .refine((data) => Boolean(data.displayName?.trim() || (data.firstName?.trim() && data.lastName?.trim())), {
    message: "Informe nome e sobrenome ou nome de exibição.",
    path: ["firstName"],
  });

export async function POST(req: NextRequest) {
  if (!verifySameOriginHeaders(req)) {
    return jsonError(403, "CSRF_VALIDATION_FAILED", "Origem inválida para cadastro.");
  }
  const context = resolveRequestContext(req);
  if (context !== "PLAYER") {
    return jsonError(
      403,
      "ADMIN_PUBLIC_REGISTRATION_DISABLED",
      "Cadastro público desabilitado no Backoffice administrativo.",
    );
  }
  try {
    const body = await parseJsonBody(req, RegisterSchema);
    const ua = getUserAgentInfo(req);
    const fullName =
      body.displayName?.trim() ||
      `${body.firstName?.trim() ?? ""} ${body.lastName?.trim() ?? ""}`.trim();
    const issued = registerPlayer(
      {
        email: body.email,
        syntheticHandle: body.syntheticHandle,
        displayName: fullName,
        password: body.password,
        declaredBirthYear: body.declaredBirthYear,
        regionCode: body.regionCode ?? "BR-LAB",
      },
      {
        ipHash: getClientIpHash(req),
        uaHash: ua.hash,
        uaLabel: ua.label,
      },
    );
    const res = NextResponse.json(
      { user: issued.user, csrfToken: issued.csrfToken, sessionId: issued.sessionId },
      { status: 201 },
    );
    setAuthCookies(res, issued, req, "PLAYER");
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
