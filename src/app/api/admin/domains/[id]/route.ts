import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { domains } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { parseId } from "@/lib/guards";
import { audit } from "@/lib/services";
import { optStr, reqStr } from "@/lib/validation";

export const dynamic = "force-dynamic";

const schema = z.object({
  nameFr: reqStr(2, 100).optional(), nameEn: reqStr(2, 100).optional(), descriptionFr: optStr(500).optional(), descriptionEn: optStr(500).optional(),
  icon: z.string().trim().regex(/^[a-z0-9-]{2,30}$/).optional(), active: z.boolean().optional(),
});

export const PATCH = authRoute(["admin"], async ({ req, user, params, ip }) => {
  const id = parseId(params.id);
  const d = await readJson(req, schema);
  const r = await db.update(domains).set(d).where(eq(domains.id, id)).returning({ id: domains.id });
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: user.id, action: "admin.domain.update", targetType: "domain", targetId: id, meta: d, ip });
  return { ok: true };
});
