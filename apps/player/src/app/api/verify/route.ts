import { NextRequest, NextResponse } from "next/server";
import { jsonPlayerError, verifyBrowserSameOrigin } from "@/lib/server/pam-proxy";
import { verifyRoundIndependently } from "@/lib/server/sim-report-client";
import { IndependentVerificationRequestSchema } from "@/lib/server/t02-contracts";

export async function POST(req: NextRequest) {
  if (!verifyBrowserSameOrigin(req)) {
    return jsonPlayerError(403, "CSRF_ORIGIN_MISMATCH", "Origem incompatível para verificação matemática.");
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = IndependentVerificationRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonPlayerError(400, "INVALID_VERIFICATION_INPUT", "Payload de verificação inválido.");
  }

  const verified = await verifyRoundIndependently(parsed.data);
  if (!verified.ok) {
    const res = jsonPlayerError(verified.status, verified.code, verified.message);
    res.headers.set("X-Core-Zero-Data-Source", verified.studioDataSource);
    return res;
  }
  return NextResponse.json(
    {
      dataOrigin: verified.dataOrigin,
      studioDataSource: verified.studioDataSource,
      report: verified.report,
    },
    { headers: { "X-Core-Zero-Data-Source": verified.studioDataSource } },
  );
}
