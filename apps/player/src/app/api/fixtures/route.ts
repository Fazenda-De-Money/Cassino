import { NextResponse } from "next/server";
import { listAuthorizedFixtures } from "@/lib/server/sim-report-client";

export async function GET() {
  const payload = await listAuthorizedFixtures();
  return NextResponse.json(payload, {
    headers: { "X-Core-Zero-Data-Source": payload.studioDataSource },
  });
}
