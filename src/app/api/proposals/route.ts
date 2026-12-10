import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { inventions, proposals } from "@/db/schema";
import { ApiError, authRoute, json, readJson } from "@/lib/api";
import { hit } from "@/lib/rate-limit";
import { audit, notify } from "@/lib/services";
import { proposalSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const POST = authRoute(["investor", "partner"], async ({ req, user, ip, t }) => {
  const rl = await hit(`proposal:${user.id}`, 20, 3600);
  if (!rl.allowed) throw new ApiError(429, "rate_limited", { retryAfter: String(rl.retryAfter) });
  const d = await readJson(req, proposalSchema);
  const [inv] = await db.select().from(inventions).where(and(eq(inventions.id, d.inventionId), eq(inventions.status, "published"))).limit(1);
  if (!inv || inv.ownerId === user.id) throw new ApiError(404, "not_found");
  const [p] = await db.insert(proposals).values({
    inventionId: inv.id, fromUserId: user.id, toUserId: inv.ownerId, type: d.type, subject: d.subject, description: d.description,
    amountUsd: d.amountUsd === null ? null : String(d.amountUsd), extra: d.extra,
  }).returning({ id: proposals.id });
  await notify(inv.ownerId, "proposal_received", { name: user.name, title: inv.title, type: t.d("ptype", d.type) }, "/dashboard/proposals");
  await audit({ actorId: user.id, action: "proposal.create", targetType: "proposal", targetId: p.id, meta: { type: d.type }, ip });
  return json({ ok: true, id: p.id }, 201);
});
