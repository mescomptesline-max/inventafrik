import { NextRequest } from "next/server";
import { proxyAuth } from "@/lib/auth-proxy";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  return proxyAuth(req, "/api/v1/auth/register", "POST", "/login?registered=pending");
}
