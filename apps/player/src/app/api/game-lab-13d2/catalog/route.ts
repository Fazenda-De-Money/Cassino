import { NextRequest, NextResponse } from "next/server";
import { requirePlayerGameAccess } from "@/lib/server/auth-session";
import { ORIGINAL_FORTUNE_DEMOS } from "@/lib/game-lab-13d2/fixture-provider";
import { AUDITED_PORTFOLIO_40 } from "@/lib/game-lab-13d2/portfolio-registry";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requirePlayerGameAccess(request, { mutating: false });
  if (!access.ok) return access.response;

  return NextResponse.json(
    {
      data_source: "LOCAL_GAME_LAB_FIXTURES_13D2",
      real_money_enabled: false,
      ledger_connected: false,
      total_audited_titles: AUDITED_PORTFOLIO_40.length,
      implemented_original_demos: ORIGINAL_FORTUNE_DEMOS.length,
      demos: ORIGINAL_FORTUNE_DEMOS.map((d) => ({
        slug: d.slug,
        title: d.title,
        subtitle: d.subtitle,
      })),
      portfolio: AUDITED_PORTFOLIO_40,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
