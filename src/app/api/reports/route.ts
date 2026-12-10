import { eq } from "drizzle-orm";
import { db } from "@/db";
import { inventions, reports, users } from "@/db/schema";
import { ApiError, authRoute, json, readJson } from "@/lib/api";
import { hit } from "@/lib/rate-limit";
import { audit } from "@/lib/services";
import { reportSchema, uuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const POST = authRoute(true, async ({ req, user, ip }) => {
  const rl = await hit(`report:${user.id}`, 10, 3600);
  if (!rl.allowed) throw new ApiError(429, "rate_limited", { retryAfter: String(rl.retryAfter) });
  const d = await readJson(req, reportSchema);
  if (d.targetType !== "message") {
    const id = uuid.safeParse(d.targetId);
    if (!id.success) throw new ApiError(404, "not_found");
    const table = d.targetType === "invention" ? inventions : users;
    const [t] = await db.select({ id: table.id }).from(table).where(eq(table.id, id.data)).limit(1);
    if (!t) throw new ApiError(404, "not_found");
  }
  const [r] = await db.insert(reports).values({ reporterId: user.id, targetType: d.targetType, targetId: d.targetId, reason: d.reason, details: d.details }).returning({ id: reports.id });
  await audit({ actorId: user.id, action: "report.create", targetType: d.targetType, targetId: d.targetId, ip });
  return json({ ok: true, id: r.id }, 201);
});
