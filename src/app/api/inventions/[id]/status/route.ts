import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { inventions } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { ownedInvention } from "@/lib/guards";
import { audit, canPublishInventions } from "@/lib/services";

export const dynamic = "force-dynamic";

export const POST = authRoute(["inventor"], async ({ req, user, params, ip }) => {
  const { action } = await readJson(req, z.object({ action: z.enum(["submit", "archive", "unarchive"]) }));
  const inv = await ownedInvention(params.id, user.id);
  let next: "pending" | "archived" | "draft";
  if (action === "submit") {
    if (!["draft", "rejected"].includes(inv.status)) throw new ApiError(409, "invalid_state");
    if (inv.summary.trim().length < 20 || inv.description.trim().length < 50) throw new ApiError(400, "validation", { description: "invalid_field" });
    if (!(await canPublishInventions(user))) throw new ApiError(403, "membership_required");
    next = "pending";
  } else if (action === "archive") {
    if (inv.status === "archived") throw new ApiError(409, "invalid_state");
    next = "archived";
  } else {
    if (inv.status !== "archived") throw new ApiError(409, "invalid_state");
    next = "draft";
  }
  await db.update(inventions).set({ status: next, updatedAt: new Date(), moderationNote: action === "submit" ? null : inv.moderationNote }).where(eq(inventions.id, inv.id));
  await audit({ actorId: user.id, action: `invention.${action}`, targetType: "invention", targetId: inv.id, ip });
  return { ok: true, status: next };
});
