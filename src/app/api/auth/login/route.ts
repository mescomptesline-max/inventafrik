import { NextRequest } from "next/server";
import { proxyAuth } from "@/lib/auth-proxy";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  let next: string | undefined;
  try { next = (await req.clone().json()).next; } catch { /* upstream validates JSON */ }
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;
  return proxyAuth(req, "/api/v1/auth/login", "POST", target);
}
