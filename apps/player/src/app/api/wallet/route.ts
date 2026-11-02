import type { NextRequest } from "next/server";
import { getAuthenticatedPlayerWallet } from "@/lib/server/wallet-service";

export async function GET(req: NextRequest) {
  return getAuthenticatedPlayerWallet(req);
}
