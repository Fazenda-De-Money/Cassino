import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "core-zero-player",
    experimentalOnly: true,
    realMoneyActive: false,
    bindHost: "127.0.0.1",
    bindPort: 3002,
    checkedAt: new Date().toISOString(),
  });
}
