import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { contents } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { parseId } from "@/lib/guards";
import { audit } from "@/lib/services";
import { reqStr } from "@/lib/validation";

export const dynamic = "force-dynamic";

const schema = z.object({
  titleFr: reqStr(2, 200).optional(), titleEn: reqStr(2, 200).optional(),
  bodyFr: z.string().trim().max(20000).optional(), bodyEn: z.string().trim().max(20000).optional(),
  published: z.boolean().optional(),
});

export const PATCH = authRoute(["admin"], async ({ req, user, params, ip }) => {
  const id = parseId(params.id);
  const d = await readJson(req, schema);
  const r = await db.update(contents).set({ ...d, ...(d.published ? { publishedAt: new Date() } : {}) }).where(eq(contents.id, id)).returning({ id: contents.id });
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: user.id, action: "admin.content.update", targetType: "content", targetId: id, ip });
  return { ok: true };
});

export const DELETE = authRoute(["admin"], async ({ user, params, ip }) => {
  const id = parseId(params.id);
  await db.delete(contents).where(eq(contents.id, id));
  await audit({ actorId: user.id, action: "admin.content.delete", targetType: "content", targetId: id, ip });
  return { ok: true };
});
