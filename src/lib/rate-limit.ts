import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

/**
 * Fixed-window counter stored in the database (works across instances/workers).
 * Returns allowed=false once `max` hits are exceeded inside the window; the key then stays blocked for `blockSec`.
 */
export async function hit(key: string, max: number, windowSec: number, blockSec = windowSec) {
  const expired = sql`${rateLimits.windowStart} < now() - make_interval(secs => ${windowSec})`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then now() else ${rateLimits.windowStart} end`,
        blockedUntil: sql`case when ${expired} then null else ${rateLimits.blockedUntil} end`,
      },
    })
    .returning();
  const now = Date.now();
  if (row.blockedUntil && row.blockedUntil.getTime() > now) return { allowed: false, retryAfter: Math.ceil((row.blockedUntil.getTime() - now) / 1000) };
  if (row.count > max) {
    await db.update(rateLimits).set({ blockedUntil: new Date(now + blockSec * 1000) }).where(eq(rateLimits.key, key));
    return { allowed: false, retryAfter: blockSec };
  }
  return { allowed: true, retryAfter: 0 };
}

export async function resetLimit(key: string) {
  await db.delete(rateLimits).where(eq(rateLimits.key, key));
}
