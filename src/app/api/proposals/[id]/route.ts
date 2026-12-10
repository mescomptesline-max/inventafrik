import { eq } from "drizzle-orm";
import { db } from "@/db";
import { inventions, proposals } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { parseId } from "@/lib/guards";
import { audit, notify } from "@/lib/services";
import { proposalActionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const OPEN = ["submitted", "in_review"];

export const PATCH = authRoute(true, async ({ req, user, params, ip }) => {
  const id = parseId(params.id);
  const { action } = await readJson(req, proposalActionSchema);
  const [p] = await db.select({ p: proposals, title: inventions.title }).from(proposals)
    .innerJoin(inventions, eq(inventions.id, proposals.inventionId)).where(eq(proposals.id, id)).limit(1);
  // Only the two parties can see/act on a proposal; anyone else gets 404 (IDOR-safe).
  if (!p || (p.p.toUserId !== user.id && p.p.fromUserId !== user.id)) throw new ApiError(404, "not_found");

  let next: "accepted" | "rejected" | "in_review" | "withdrawn";
  if (action === "withdraw") {
    if (p.p.fromUserId !== user.id || !OPEN.includes(p.p.status)) throw new ApiError(409, "invalid_state");
    next = "withdrawn";
  } else {
    if (p.p.toUserId !== user.id || !OPEN.includes(p.p.status)) throw new ApiError(p.p.toUserId !== user.id ? 403 : 409, p.p.toUserId !== user.id ? "forbidden" : "invalid_state");
    if (action === "review" && p.p.status !== "submitted") throw new ApiError(409, "invalid_state");
    next = action === "accept" ? "accepted" : action === "reject" ? "rejected" : "in_review";
  }
  await db.update(proposals).set({ status: next, updatedAt: new Date() }).where(eq(proposals.id, id));
  if (next === "accepted" || next === "rejected" || next === "in_review") {
    const type = next === "accepted" ? "proposal_accepted" : next === "rejected" ? "proposal_rejected" : "proposal_in_review";
    await notify(p.p.fromUserId, type, { title: p.title }, "/dashboard/proposals");
  }
  await audit({ actorId: user.id, action: `proposal.${next}`, targetType: "proposal", targetId: id, ip });
  return { ok: true, status: next };
});
