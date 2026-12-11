import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedPlayer } from "@/lib/server/auth-session";
import { getCatalogIntegrityManifest } from "@/lib/server/catalog-integrity";

export async function GET(req: NextRequest) {
  const auth = await requireAuthenticatedPlayer(req);
  if (!auth.ok) return auth.response;

  return NextResponse.json(getCatalogIntegrityManifest(), {
    status: 200,
    headers: { "cache-control": "no-store" },
  });
}
