import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedPlayer } from "@/lib/server/auth-session";
import { listAuthorizedFixtures } from "@/lib/server/sim-report-client";

export async function GET(req: NextRequest) {
  const payload = await listAuthorizedFixtures();
  const exposeEndpoint =
    process.env.NODE_ENV !== "production" ||
    process.env.PLAYER_ALLOW_PUBLIC_DIAGNOSTICS === "true" ||
    (await requireAuthenticatedPlayer(req)).ok;

  return NextResponse.json(
    exposeEndpoint ? payload : { ...payload, endpoint: "internal" },
    {
      headers: {
        "X-Core-Zero-Data-Source": payload.studioDataSource,
        "Cache-Control": "no-store",
      },
    },
  );
}
