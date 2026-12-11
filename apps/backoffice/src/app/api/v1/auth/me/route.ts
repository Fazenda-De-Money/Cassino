import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/security/guard";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { requireCsrf: false });
  if (!auth.ok) return auth.response;
  return NextResponse.json({ actor: auth.actor }, { headers: { "Cache-Control": "no-store" } });
}
