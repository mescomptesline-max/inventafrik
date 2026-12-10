import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { authRoute, readForm } from "@/lib/api";
import { IMAGE_MIME, MAX_IMAGE_BYTES } from "@/lib/constants";
import { storage, publicUrl } from "@/lib/storage";
import { newKey, validateUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export const POST = authRoute(true, async ({ req, user }) => {
  const fd = await readForm(req);
  const up = await validateUpload(fd.get("file"), IMAGE_MIME, MAX_IMAGE_BYTES);
  const key = newKey(`avatars/${user.id}`, up.ext);
  await storage().put("public", key, up.buffer, up.mime);
  const [old] = await db.select({ k: profiles.avatarKey }).from(profiles).where(eq(profiles.userId, user.id)).limit(1);
  await db.insert(profiles).values({ userId: user.id, avatarKey: key }).onConflictDoUpdate({ target: profiles.userId, set: { avatarKey: key, updatedAt: new Date() } });
  if (old?.k) await storage().delete("public", old.k).catch(() => undefined);
  return { ok: true, url: publicUrl(key) };
});
