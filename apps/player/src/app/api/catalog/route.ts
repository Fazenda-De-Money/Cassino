import { NextResponse } from "next/server";
import { getExperimentalCatalog } from "@/lib/server/game-engine-client";

export async function GET() {
  return NextResponse.json(await getExperimentalCatalog());
}
