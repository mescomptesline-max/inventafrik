import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { inventions } from "@/db/schema";
import { ApiError } from "@/lib/api";
import { uuid } from "@/lib/validation";

export function parseId(v: string | undefined): string {
  const r = uuid.safeParse(v);
  if (!r.success) throw new ApiError(404, "not_found");
  return r.data;
}

/** Ownership check (anti-IDOR): returns 404 — not 403 — when the resource is absent OR belongs to someone else. */
export async function ownedInvention(idRaw: string | undefined, userId: string) {
  const id = parseId(idRaw);
  const [inv] = await db.select().from(inventions).where(and(eq(inventions.id, id), eq(inventions.ownerId, userId))).limit(1);
  if (!inv) throw new ApiError(404, "not_found");
  return inv;
}
