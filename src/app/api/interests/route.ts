import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { interests, inventions } from "@/db/schema";
import { ApiError, authRoute, json, readJson } from "@/lib/api";
import { hit } from "@/lib/rate-limit";
import { audit, notify } from "@/lib/services";
import { interestSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const POST = authRoute(["investor", "partner"], async ({ req, user, ip }) => {
  const rl = await hit(`interest:${user.id}`, 30, 3600);
  if (!rl.allowed) throw new ApiError(429, "rate_limited", { retryAfter: String(rl.retryAfter) });
  const d = await readJson(req, interestSchema);
  const [inv] = await db.select().from(inventions).where(and(eq(inventions.id, d.inventionId), eq(inventions.status, "published"))).limit(1);
  if (!inv || inv.ownerId === user.id) throw new ApiError(404, "not_found");
  const [row] = await db.insert(interests).values({ inventionId: inv.id, fromUserId: user.id, message: d.message })
    .onConflictDoNothing().returning({ id: interests.id });
  if (!row) throw new ApiError(409, "conflict");
  await notify(inv.ownerId, "interest_received", { name: user.name, title: inv.title }, "/dashboard/interests");
  await audit({ actorId: user.id, action: "interest.create", targetType: "invention", targetId: inv.id, ip });
  return json({ ok: true, id: row.id }, 201);
});
