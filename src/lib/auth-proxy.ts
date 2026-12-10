import { NextRequest, NextResponse } from "next/server";
import { callInventAfrik } from "@/lib/inventafrik-api";

export async function proxyAuth(request: NextRequest, endpoint: string, method: string, redirect?: string) {
  let body: string | undefined;
  if (method !== "GET") body = await request.text();
  const upstream = await callInventAfrik(endpoint, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body,
  });
  const raw = await upstream.text();
  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(raw) as Record<string, unknown>; } catch { payload = { error: "invalid_upstream_response" }; }
  const data = (payload.data && typeof payload.data === "object" ? payload.data : {}) as Record<string, unknown>;
  const role = typeof data.role === "string" ? data.role : "";
  const resolvedRedirect = redirect ?? (endpoint.endsWith("/login") ? (role === "admin" ? "/admin" : "/dashboard") : undefined);
  const responseBody = upstream.ok
    ? { ok: true, ...payload, ...(resolvedRedirect ? { redirect: resolvedRedirect } : {}) }
    : { error: { code: String(payload.error ?? "request_failed"), message: String(payload.error ?? "request_failed") } };
  const response = NextResponse.json(responseBody, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
  const setCookies = upstream.headers.getSetCookie?.() ?? (upstream.headers.get("set-cookie") ? [upstream.headers.get("set-cookie")!] : []);
  for (const cookie of setCookies) response.headers.append("Set-Cookie", cookie);
  return response;
}
