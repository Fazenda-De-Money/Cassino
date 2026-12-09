import { NextRequest, NextResponse } from "next/server";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import { createSyntheticSession } from "@/lib/poc-13d1/fixture-service";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requirePlayerGameAccess(request, { mutating: false });
  if (!access.ok) return access.response;

  return NextResponse.json(createSyntheticSession(), {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
