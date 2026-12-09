import { NextResponse, type NextRequest } from "next/server";
import { handleStakeRgsRequest } from "@/lib/server/stake-rgs-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ game: string; endpoint: string[] }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  const { game, endpoint } = await context.params;
  const subPath = `/${endpoint.join("/")}`;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const result = handleStakeRgsRequest(game, subPath, body && typeof body === "object" ? body : {});
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(req: NextRequest, context: RouteContext) {
  const { game, endpoint } = await context.params;
  const subPath = `/${endpoint.join("/")}`;
  const sessionID = req.nextUrl.searchParams.get("sessionID") ?? undefined;
  const result = handleStakeRgsRequest(game, subPath, sessionID ? { sessionID } : {});
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
