import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { contactMessages, reports } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { parseId } from "@/lib/guards";
import { audit } from "@/lib/services";

export const dynamic = "force-dynamic";

// id = report id, or contact message id when action = "handled"
const schema = z.object({ action: z.enum(["reviewing", "resolved", "dismissed", "handled"]) });

export const PATCH = authRoute(["admin"], async ({ req, user, params, ip }) => {
  const id = parseId(params.id);
  const { action } = await readJson(req, schema);
  if (action === "handled") {
    const r = await db.update(contactMessages).set({ handled: true }).where(eq(contactMessages.id, id)).returning({ id: contactMessages.id });
    if (!r.length) throw new ApiError(404, "not_found");
  } else {
    const r = await db.update(reports).set({ status: action, resolvedBy: user.id }).where(eq(reports.id, id)).returning({ id: reports.id });
    if (!r.length) throw new ApiError(404, "not_found");
  }
  await audit({ actorId: user.id, action: `admin.report.${action}`, targetType: "report", targetId: id, ip });
  return { ok: true };
});
