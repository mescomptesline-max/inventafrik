import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { verifications } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { parseId } from "@/lib/guards";
import { audit, notify } from "@/lib/services";

export const dynamic = "force-dynamic";

const schema = z.object({ action: z.enum(["approve", "reject", "info", "review"]), adminNote: z.string().trim().max(1500).optional().nullable() });

export const PATCH = authRoute(["admin"], async ({ req, user, params, ip, t }) => {
  const id = parseId(params.id);
  const d = await readJson(req, schema);
  const [v] = await db.select().from(verifications).where(eq(verifications.id, id)).limit(1);
  if (!v) throw new ApiError(404, "not_found");
  if (v.userId === user.id) throw new ApiError(403, "forbidden"); // no self-verification
  if (["approve", "reject", "info"].includes(d.action) === false && v.status === "approved") throw new ApiError(409, "invalid_state");
  if ((d.action === "reject" || d.action === "info") && !d.adminNote) throw new ApiError(400, "validation", { adminNote: "invalid_field" });

  const status = ({ approve: "approved", reject: "rejected", info: "info_requested", review: "in_review" } as const)[d.action];
  await db.update(verifications).set({ status, adminNote: d.adminNote ?? v.adminNote, reviewerId: user.id, updatedAt: new Date() }).where(eq(verifications.id, id));
  const typeLabel = t.d("vtype", v.type);
  if (status === "approved") await notify(v.userId, "profile_verified", { type: typeLabel }, "/dashboard/verification");
  else await notify(v.userId, "verification_update", { type: typeLabel, status: t.d("vstatus", status) }, "/dashboard/verification");
  await audit({ actorId: user.id, action: `admin.verification.${d.action}`, targetType: "verification", targetId: id, meta: { type: v.type }, ip });
  return { ok: true, status };
});
