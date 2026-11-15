import { NextResponse } from "next/server";
import { probeFivePortTopology } from "@/lib/server/services-health";

export async function GET() {
  const services = await probeFivePortTopology();
  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    services,
  });
}
