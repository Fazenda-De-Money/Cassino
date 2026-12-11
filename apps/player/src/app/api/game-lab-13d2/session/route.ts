import { NextRequest, NextResponse } from "next/server";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import { FixtureProvider } from "@/lib/game-lab-13d2/fixture-provider";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requirePlayerGameAccess(request, { mutating: false });
  if (!access.ok) return access.response;

  const demo = request.nextUrl.searchParams.get("demo") ?? "guardian-lynx";
  try {
    const session = FixtureProvider.getSession(demo);
    return NextResponse.json(session, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Demonstração inválida." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}
