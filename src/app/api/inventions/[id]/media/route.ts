import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { inventionMedia, inventions } from "@/db/schema";
import { ApiError, authRoute, formString, readForm, readJson } from "@/lib/api";
import { IMAGE_MIME, MAX_IMAGE_BYTES } from "@/lib/constants";
import { ownedInvention, parseId } from "@/lib/guards";
import { audit } from "@/lib/services";
import { storage } from "@/lib/storage";
import { newKey, validateUpload } from "@/lib/uploads";
import { parseVideoUrl } from "@/lib/validation";

export const dynamic = "force-dynamic";
const MAX_MEDIA = 12;

export const POST = authRoute(["inventor"], async ({ req, user, params, ip }) => {
  const inv = await ownedInvention(params.id, user.id);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(inventionMedia).where(eq(inventionMedia.inventionId, inv.id));
  if (n >= MAX_MEDIA) throw new ApiError(409, "conflict");
  const fd = await readForm(req);
  const caption = formString(fd, "caption")?.trim().slice(0, 200) || null;
  const videoRaw = formString(fd, "videoUrl")?.trim();

  let row: typeof inventionMedia.$inferInsert;
  if (videoRaw) {
    const embed = parseVideoUrl(videoRaw);
    if (!embed) throw new ApiError(400, "validation", { videoUrl: "invalid_field" });
    row = { inventionId: inv.id, kind: "video", videoUrl: embed, caption, position: n };
  } else {
    const up = await validateUpload(fd.get("file"), IMAGE_MIME, MAX_IMAGE_BYTES);
    const key = newKey(`inventions/${inv.id}`, up.ext);
    await storage().put("public", key, up.buffer, up.mime);
    row = { inventionId: inv.id, kind: "image", storageKey: key, caption, position: n };
  }
  const [m] = await db.insert(inventionMedia).values(row).returning({ id: inventionMedia.id });
  if (row.kind === "image" && !inv.mainMediaId) await db.update(inventions).set({ mainMediaId: m.id }).where(eq(inventions.id, inv.id));
  await audit({ actorId: user.id, action: "invention.media_add", targetType: "invention", targetId: inv.id, meta: { kind: row.kind }, ip });
  return { ok: true, id: m.id };
});

export const PATCH = authRoute(["inventor"], async ({ req, user, params }) => {
  const inv = await ownedInvention(params.id, user.id);
  const { mediaId } = await readJson(req, z.object({ mediaId: z.string().uuid(), action: z.literal("main") }));
  const [m] = await db.select().from(inventionMedia).where(and(eq(inventionMedia.id, mediaId), eq(inventionMedia.inventionId, inv.id), eq(inventionMedia.kind, "image"))).limit(1);
  if (!m) throw new ApiError(404, "not_found");
  await db.update(inventions).set({ mainMediaId: m.id }).where(eq(inventions.id, inv.id));
  return { ok: true };
});

export const DELETE = authRoute(["inventor"], async ({ req, user, params, ip }) => {
  const inv = await ownedInvention(params.id, user.id);
  const mediaId = parseId(req.nextUrl.searchParams.get("mediaId") ?? undefined);
  const [m] = await db.select().from(inventionMedia).where(and(eq(inventionMedia.id, mediaId), eq(inventionMedia.inventionId, inv.id))).limit(1);
  if (!m) throw new ApiError(404, "not_found");
  if (inv.mainMediaId === m.id) await db.update(inventions).set({ mainMediaId: null }).where(eq(inventions.id, inv.id));
  await db.delete(inventionMedia).where(eq(inventionMedia.id, m.id));
  if (m.storageKey) await storage().delete("public", m.storageKey).catch(() => undefined);
  await audit({ actorId: user.id, action: "invention.media_remove", targetType: "invention", targetId: inv.id, ip });
  return { ok: true };
});
