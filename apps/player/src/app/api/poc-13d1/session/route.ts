import { NextResponse } from "next/server";
import { createSyntheticSession } from "@/lib/poc-13d1/fixture-service";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(createSyntheticSession(), {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
