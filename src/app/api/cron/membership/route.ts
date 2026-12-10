import { and, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { memberships } from "@/db/schema";
import { ApiError, publicRoute } from "@/lib/api";
import { safeEqual } from "@/lib/payments";
import { getSettings, notify } from "@/lib/services";

export const dynamic = "force-dynamic";

/** Scheduled job (Cloudflare Cron Trigger / any scheduler): expire memberships + warn before expiry. Bearer CRON_SECRET required. */
export const POST = publicRoute(async ({ req }) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new ApiError(503, "not_configured");
  const auth = req.headers.get("authorization") ?? "";
  if (!safeEqual(auth, `Bearer ${secret}`)) throw new ApiError(401, "unauthorized");

  const expired = await db.update(memberships).set({ status: "expired" })
    .where(and(eq(memberships.status, "active"), lte(memberships.expiresAt, sql`now()`))).returning({ id: memberships.id });

  const days = (await getSettings()).membership_expiry_warning_days;
  const soon = await db.select().from(memberships).where(and(
    eq(memberships.status, "active"), gt(memberships.expiresAt, sql`now()`),
    lte(memberships.expiresAt, sql`now() + make_interval(days => ${days})`), isNull(memberships.expiryNotifiedAt)));
  for (const m of soon) {
    await notify(m.userId, "membership_expiring", { date: m.expiresAt!.toISOString().slice(0, 10) }, "/dashboard/membership");
    await db.update(memberships).set({ expiryNotifiedAt: new Date() }).where(eq(memberships.id, m.id));
  }
  return { ok: true, expired: expired.length, warned: soon.length };
}, { csrf: false });
