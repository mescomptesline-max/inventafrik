import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { inventions, verificationDocuments, verifications } from "@/db/schema";
import { ApiError, authRoute, formString, json, readForm } from "@/lib/api";
import { DOC_MIME, MAX_DOC_BYTES } from "@/lib/constants";
import { parseId } from "@/lib/guards";
import { audit } from "@/lib/services";
import { storage } from "@/lib/storage";
import { newKey, validateUpload } from "@/lib/uploads";
import { verificationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

// Create a verification request (or answer an "info_requested" one with verificationId). Documents are PRIVATE.
export const POST = authRoute(["inventor", "investor", "partner"], async ({ req, user, ip }) => {
  const fd = await readForm(req);
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 5);
  if (!files.length) throw new ApiError(400, "file_required");

  let verificationId: string;
  const existingId = formString(fd, "verificationId");
  if (existingId) {
    const [v] = await db.select().from(verifications).where(and(eq(verifications.id, parseId(existingId)), eq(verifications.userId, user.id))).limit(1);
    if (!v) throw new ApiError(404, "not_found");
    if (v.status !== "info_requested") throw new ApiError(409, "invalid_state");
    verificationId = v.id;
  } else {
    const d = verificationSchema.parse({ type: formString(fd, "type"), inventionId: formString(fd, "inventionId"), note: formString(fd, "note") });
    if (d.type === "invention" || d.type === "intellectual_property") {
      if (user.role !== "inventor" || !d.inventionId) throw new ApiError(400, "validation", { inventionId: "invalid_field" });
      const [inv] = await db.select({ id: inventions.id }).from(inventions).where(and(eq(inventions.id, d.inventionId), eq(inventions.ownerId, user.id))).limit(1);
      if (!inv) throw new ApiError(404, "not_found");
    } else if (d.inventionId) throw new ApiError(400, "validation", { inventionId: "invalid_field" });
    const [open] = await db.select({ id: verifications.id }).from(verifications).where(and(
      eq(verifications.userId, user.id), eq(verifications.type, d.type), inArray(verifications.status, ["pending", "in_review", "info_requested"]),
      d.inventionId ? eq(verifications.inventionId, d.inventionId) : undefined)).limit(1);
    if (open) throw new ApiError(409, "conflict");
    const [v] = await db.insert(verifications).values({ userId: user.id, inventionId: d.inventionId, type: d.type, note: d.note }).returning({ id: verifications.id });
    verificationId = v.id;
  }
  for (const f of files) {
    const up = await validateUpload(f, DOC_MIME, MAX_DOC_BYTES);
    const key = newKey(`verifications/${verificationId}`, up.ext);
    await storage().put("private", key, up.buffer, up.mime);
    await db.insert(verificationDocuments).values({ verificationId, storageKey: key, filename: up.filename, mime: up.mime, size: up.size });
  }
  if (existingId) await db.update(verifications).set({ status: "pending", updatedAt: new Date() }).where(eq(verifications.id, verificationId));
  await audit({ actorId: user.id, action: "verification.submit", targetType: "verification", targetId: verificationId, ip });
  return json({ ok: true, id: verificationId }, 201);
});
