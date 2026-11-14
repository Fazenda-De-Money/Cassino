import { NextResponse } from "next/server";
import { listSimulations } from "@/lib/server/sim-report-client";

export async function GET() {
  const payload = await listSimulations();
  return NextResponse.json(payload);
}
