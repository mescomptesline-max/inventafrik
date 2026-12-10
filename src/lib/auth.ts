import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { workerSession, INVENTAFRIK_SESSION_COOKIE } from "@/lib/inventafrik-api";
import type { Role, UserStatus } from "@/lib/constants";

export const SESSION_COOKIE = INVENTAFRIK_SESSION_COOKIE;
export type SessionUser = { id: string; email: string; name: string; role: Role; status: UserStatus; locale: string };

export async function getUserByToken(token: string | undefined | null): Promise<SessionUser | null> {
  return workerSession(token) as Promise<SessionUser | null>;
}

export async function destroySession(_token: string | undefined | null) {
  // Session revocation is performed by the D1 Worker logout endpoint.
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  return getUserByToken(jar.get(SESSION_COOKIE)?.value);
});

export function homeFor(role: Role) {
  return role === "admin" ? "/admin" : "/dashboard";
}

export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    const had = (await cookies()).has(SESSION_COOKIE);
    redirect(had ? "/login?expired=1" : "/login");
  }
  if (roles && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  return next;
}
