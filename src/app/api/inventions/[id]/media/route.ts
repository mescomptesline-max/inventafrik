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
  const fd = await readForm(req);
  const caption = formString(fd, "caption")?.trim().slice(0, 200) || null;
  const videoRaw = formString(fd, "videoUrl")?.trim();

  let row: typeof inventionMedia.$inferInsert;
  let upload: Awaited<ReturnType<typeof validateUpload>> | null = null;
  if (videoRaw) {
    const embed = parseVideoUrl(videoRaw);
    if (!embed) throw new ApiError(400, "validation", { videoUrl: "invalid_field" });
    row = { inventionId: inv.id, kind: "video", videoUrl: embed, caption };
  } else {
    upload = await validateUpload(fd.get("file"), IMAGE_MIME, MAX_IMAGE_BYTES);
    const key = newKey(`inventions/${inv.id}`, upload.ext);
    row = { inventionId: inv.id, kind: "image", storageKey: key, caption };
  }

  let mediaId: string;
  try {
    const [created] = await db.transaction(async (tx) => {
      // Serialize media additions for this invention so concurrent requests respect the quota and position.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${inv.id}))`);
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(inventionMedia)
        .where(eq(inventionMedia.inventionId, inv.id));
      if (n >= MAX_MEDIA) throw new ApiError(409, "conflict");
      const nextRow = { ...row, position: n };
      if (upload && nextRow.kind === "image") {
        await storage().put("public", nextRow.storageKey!, upload.buffer, upload.mime);
      }
      const [inserted] = await tx.insert(inventionMedia).values(nextRow).returning({ id: inventionMedia.id });
      if (nextRow.kind === "image" && !inv.mainMediaId) {
        await tx.update(inventions).set({ mainMediaId: inserted.id }).where(eq(inventions.id, inv.id));
      }
      return [inserted];
    });
    mediaId = created.id;
  } catch (error) {
    if (row.kind === "image" && row.storageKey) await storage().delete("public", row.storageKey).catch(() => undefined);
    throw error;
  }

  await audit({ actorId: user.id, action: "invention.media_add", targetType: "invention", targetId: inv.id, meta: { kind: row.kind }, ip });
  return { ok: true, id: mediaId };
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
