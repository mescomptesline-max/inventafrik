import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { contents } from "@/db/schema";
import { ApiError, authRoute, json, readJson } from "@/lib/api";
import { CONTENT_KINDS } from "@/lib/constants";
import { audit } from "@/lib/services";
import { boolish, reqStr } from "@/lib/validation";

export const dynamic = "force-dynamic";

const schema = z.object({
  kind: z.enum(CONTENT_KINDS),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,80}$/),
  titleFr: reqStr(2, 200), titleEn: reqStr(2, 200),
  bodyFr: z.string().trim().max(20000).default(""), bodyEn: z.string().trim().max(20000).default(""),
  published: boolish,
});

export const POST = authRoute(["admin"], async ({ req, user, ip }) => {
  const d = await readJson(req, schema);
  const [dup] = await db.select({ id: contents.id }).from(contents).where(eq(contents.slug, d.slug)).limit(1);
  if (dup) throw new ApiError(409, "conflict");
  const [row] = await db.insert(contents).values({ ...d, publishedAt: d.published ? new Date() : null }).returning({ id: contents.id });
  await audit({ actorId: user.id, action: "admin.content.create", targetType: "content", targetId: row.id, ip });
  return json({ ok: true, id: row.id }, 201);
});
