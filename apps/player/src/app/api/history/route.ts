import type { NextRequest } from "next/server";
import { getAuthenticatedPlayerHistory } from "@/lib/server/wallet-service";

export async function GET(req: NextRequest) {
  return getAuthenticatedPlayerHistory(req);
}
