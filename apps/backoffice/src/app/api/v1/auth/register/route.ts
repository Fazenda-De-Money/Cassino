import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { setAuthCookies } from "@/lib/security/csrf";
import { getClientIpHash, getUserAgentInfo } from "@/lib/security/guard";
import { registerPlayer } from "@/lib/services/auth-service";

const RegisterSchema = z
  .object({
    email: z.string().email().max(120),
    syntheticHandle: z
      .string()
      .min(3)
      .max(32)
      .regex(/^[a-zA-Z0-9_.-]+$/),
    displayName: z.string().min(2).max(80),
    password: z.string().min(10).max(128),
    declaredBirthYear: z.number().int().min(1920).max(2025),
    regionCode: z.string().min(2).max(16).default("BR-LAB"),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const body = await parseJsonBody(req, RegisterSchema);
    const ua = getUserAgentInfo(req);
    const issued = registerPlayer(
      { ...body, regionCode: body.regionCode ?? "BR-LAB" },
      {
      ipHash: getClientIpHash(req),
      uaHash: ua.hash,
      uaLabel: ua.label,
    });
    const res = NextResponse.json(
      { user: issued.user, csrfToken: issued.csrfToken, sessionId: issued.sessionId },
      { status: 201 },
    );
    setAuthCookies(res, issued, req);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
