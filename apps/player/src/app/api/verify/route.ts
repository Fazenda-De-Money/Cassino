import { NextRequest, NextResponse } from "next/server";
import { jsonPlayerError, verifyBrowserSameOrigin } from "@/lib/server/pam-proxy";
import { verifyRoundIndependently } from "@/lib/server/sim-report-client";
import { IndependentVerificationRequestSchema } from "@/lib/server/t02-contracts";

export async function POST(req: NextRequest) {
  if (!verifyBrowserSameOrigin(req)) {
    const denied = jsonPlayerError(403, "CSRF_ORIGIN_MISMATCH", "Origem incompatível para verificação matemática.");
    denied.headers.set("Cache-Control", "no-store");
    return denied;
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = IndependentVerificationRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const invalid = jsonPlayerError(400, "INVALID_VERIFICATION_INPUT", "Payload de verificação inválido.");
    invalid.headers.set("Cache-Control", "no-store");
    return invalid;
  }

  const verified = await verifyRoundIndependently(parsed.data);
  if (!verified.ok) {
    const res = jsonPlayerError(verified.status, verified.code, verified.message);
    res.headers.set("X-Core-Zero-Data-Source", verified.studioDataSource);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
  return NextResponse.json(
    {
      dataOrigin: verified.dataOrigin,
      studioDataSource: verified.studioDataSource,
      report: verified.report,
    },
    {
      headers: {
        "X-Core-Zero-Data-Source": verified.studioDataSource,
        "Cache-Control": "no-store",
      },
    },
  );
}
