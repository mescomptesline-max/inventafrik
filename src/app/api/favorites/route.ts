import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { favorites, inventions } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

// Toggle. The user id always comes from the session.
export const POST = authRoute(true, async ({ req, user }) => {
  const { inventionId } = await readJson(req, z.object({ inventionId: z.string().uuid() }));
  const [inv] = await db.select({ id: inventions.id }).from(inventions).where(and(eq(inventions.id, inventionId), eq(inventions.status, "published"))).limit(1);
  if (!inv) throw new ApiError(404, "not_found");
  const [existing] = await db.select().from(favorites).where(and(eq(favorites.userId, user.id), eq(favorites.inventionId, inventionId))).limit(1);
  if (existing) {
    await db.delete(favorites).where(and(eq(favorites.userId, user.id), eq(favorites.inventionId, inventionId)));
    return { ok: true, favorited: false };
  }
  await db.insert(favorites).values({ userId: user.id, inventionId }).onConflictDoNothing();
  return { ok: true, favorited: true };
});
