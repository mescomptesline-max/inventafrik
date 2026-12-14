import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { memberships, users } from "@/db/schema";
import { ApiError, authRoute, json, readJson } from "@/lib/api";
import { audit, notify } from "@/lib/services";

export const dynamic = "force-dynamic";

const schema = z.object({ userId: z.string().uuid(), action: z.enum(["grant", "revoke"]), days: z.coerce.number().int().min(1).max(3650).default(365) });

// Manual administrative grant: recorded as source "admin_grant", with NO payment row (no fake transaction).
export const POST = authRoute(["admin"], async ({ req, user, ip }) => {
  const d = await readJson(req, schema);
  const [target] = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, d.userId)).limit(1);
  if (!target || target.role !== "inventor") throw new ApiError(404, "not_found");
  const days = d.days ?? 365; // schema default; keeps the type non-optional
  if (d.action === "grant") {
    const expires = new Date(Date.now() + days * 86_400_000);
    await db.insert(memberships).values({ userId: d.userId, status: "active", source: "admin_grant", startsAt: new Date(), expiresAt: expires });
    await notify(d.userId, "membership_activated", { date: expires.toISOString().slice(0, 10) }, "/dashboard/membership");
  } else {
    await db.update(memberships).set({ status: "cancelled" }).where(and(eq(memberships.userId, d.userId), eq(memberships.status, "active")));
  }
  await audit({ actorId: user.id, action: `admin.membership.${d.action}`, targetType: "user", targetId: d.userId, meta: { days }, ip });
  return json({ ok: true });
});
