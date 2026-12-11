import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "core-zero-backoffice-pam",
    experimentalOnly: true,
    realMoneyActive: false,
    checkedAt: new Date().toISOString(),
  });
}
