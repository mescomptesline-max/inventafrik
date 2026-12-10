import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { inventions } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { parseId } from "@/lib/guards";
import { audit, notify } from "@/lib/services";

export const dynamic = "force-dynamic";

const schema = z.object({ action: z.enum(["approve", "reject", "unpublish"]), note: z.string().trim().max(1000).optional().nullable() });

export const PATCH = authRoute(["admin"], async ({ req, user, params, ip }) => {
  const id = parseId(params.id);
  const d = await readJson(req, schema);
  const [inv] = await db.select().from(inventions).where(eq(inventions.id, id)).limit(1);
  if (!inv) throw new ApiError(404, "not_found");

  if (d.action === "approve") {
    if (!["pending", "rejected"].includes(inv.status)) throw new ApiError(409, "invalid_state");
    await db.update(inventions).set({ status: "published", publishedAt: inv.publishedAt ?? new Date(), moderationNote: null, updatedAt: new Date() }).where(eq(inventions.id, id));
    await notify(inv.ownerId, "invention_published", { title: inv.title }, "/dashboard/inventions");
  } else if (d.action === "reject") {
    if (!["pending", "published"].includes(inv.status)) throw new ApiError(409, "invalid_state");
    if (!d.note) throw new ApiError(400, "validation", { note: "invalid_field" });
    await db.update(inventions).set({ status: "rejected", moderationNote: d.note, updatedAt: new Date() }).where(eq(inventions.id, id));
    await notify(inv.ownerId, "invention_rejected", { title: inv.title }, "/dashboard/inventions");
  } else {
    if (inv.status !== "published") throw new ApiError(409, "invalid_state");
    await db.update(inventions).set({ status: "archived", moderationNote: d.note ?? null, updatedAt: new Date() }).where(eq(inventions.id, id));
  }
  await audit({ actorId: user.id, action: `admin.invention.${d.action}`, targetType: "invention", targetId: id, meta: { note: d.note, from: inv.status }, ip });
  return { ok: true };
});
