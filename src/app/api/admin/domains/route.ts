import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { domains } from "@/db/schema";
import { ApiError, authRoute, json, readJson } from "@/lib/api";
import { audit } from "@/lib/services";
import { boolish, optStr, reqStr } from "@/lib/validation";

export const dynamic = "force-dynamic";

const domainSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,50}$/),
  nameFr: reqStr(2, 100), nameEn: reqStr(2, 100), descriptionFr: optStr(500), descriptionEn: optStr(500),
  icon: z.string().trim().regex(/^[a-z0-9-]{2,30}$/).default("lightbulb"),
  active: boolish.default(true),
});

export const POST = authRoute(["admin"], async ({ req, user, ip }) => {
  const d = await readJson(req, domainSchema);
  const [dup] = await db.select({ id: domains.id }).from(domains).where(eq(domains.slug, d.slug)).limit(1);
  if (dup) throw new ApiError(409, "conflict");
  const [row] = await db.insert(domains).values(d).returning({ id: domains.id });
  await audit({ actorId: user.id, action: "admin.domain.create", targetType: "domain", targetId: row.id, ip });
  return json({ ok: true, id: row.id }, 201);
});
