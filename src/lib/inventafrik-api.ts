import { cookies } from "next/headers";

const API_BASE = (process.env.INVENTAFRIK_API_URL ?? "https://inventafrik-staging.cyberagonet.workers.dev").replace(/\/$/, "");
export const INVENTAFRIK_SESSION_COOKIE = "ia_session";

export async function callInventAfrik(path: string, init: RequestInit = {}) {
  const jar = await cookies();
  const token = jar.get(INVENTAFRIK_SESSION_COOKIE)?.value;
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Origin", API_BASE);
  if (token) headers.set("Cookie", `${INVENTAFRIK_SESSION_COOKIE}=${token}`);
  return fetch(`${API_BASE}${path}`, { ...init, headers, cache: "no-store", redirect: "manual" });
}

export async function workerSession(token?: string | null) {
  if (!token) return null;
  const response = await fetch(`${API_BASE}/api/v1/auth/me`, {
    headers: { Accept: "application/json", Cookie: `${INVENTAFRIK_SESSION_COOKIE}=${token}` },
    cache: "no-store",
  });
  if (!response.ok) return null;
  const body = await response.json() as { data?: Record<string, unknown> };
  const u = body.data;
  if (!u || typeof u.id !== "string" || typeof u.email !== "string" || typeof u.role !== "string") return null;
  return {
    id: u.id,
    email: u.email,
    name: typeof u.name === "string" ? u.name : "",
    role: u.role as "inventor" | "investor" | "partner" | "admin",
    status: (typeof u.status === "string" ? u.status : "active") as "active" | "pending" | "suspended",
    locale: u.locale === "en" ? "en" : "fr",
  };
}
