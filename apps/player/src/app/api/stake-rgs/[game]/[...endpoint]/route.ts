import { NextResponse, type NextRequest } from "next/server";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import { handleStakeRgsRequest } from "@/lib/server/stake-rgs-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ game: string; endpoint: string[] }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  const access = await requirePlayerGameAccess(req, { mutating: true });
  if (!access.ok) return access.response;

  const { game, endpoint } = await context.params;
  const subPath = `/${endpoint.join("/")}`;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const result = handleStakeRgsRequest(
    game,
    subPath,
    body && typeof body === "object" ? body : {},
    access.actor.id,
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(req: NextRequest, context: RouteContext) {
  const access = await requirePlayerGameAccess(req, { mutating: false });
  if (!access.ok) return access.response;

  const { game, endpoint } = await context.params;
  const subPath = `/${endpoint.join("/")}`;
  const sessionID = req.nextUrl.searchParams.get("sessionID") ?? undefined;
  const result = handleStakeRgsRequest(game, subPath, sessionID ? { sessionID } : {}, access.actor.id);
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
