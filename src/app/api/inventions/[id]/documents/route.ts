import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { inventionDocuments } from "@/db/schema";
import { ApiError, authRoute, formString, readForm } from "@/lib/api";
import { DOC_MIME, MAX_DOC_BYTES } from "@/lib/constants";
import { ownedInvention, parseId } from "@/lib/guards";
import { audit } from "@/lib/services";
import { storage } from "@/lib/storage";
import { newKey, validateUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

// Confidential documents go to the PRIVATE bucket and are only readable through /api/files/document/<id>.
export const POST = authRoute(["inventor"], async ({ req, user, params, ip }) => {
  const inv = await ownedInvention(params.id, user.id);
  const fd = await readForm(req);
  const kindRaw = formString(fd, "kind");
  const kind = kindRaw === "intellectual_property" ? "intellectual_property" : "technical";
  const up = await validateUpload(fd.get("file"), DOC_MIME, MAX_DOC_BYTES);
  const key = newKey(`documents/${inv.id}`, up.ext);
  let documentId: string;

  try {
    const [created] = await db.transaction(async (tx) => {
      // Serialize uploads for this invention to enforce the 20-document quota under concurrency.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${inv.id}))`);
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(inventionDocuments)
        .where(eq(inventionDocuments.inventionId, inv.id));
      if (n >= 20) throw new ApiError(409, "conflict");
      await storage().put("private", key, up.buffer, up.mime);
      return tx.insert(inventionDocuments).values({
        inventionId: inv.id, ownerId: user.id, kind, storageKey: key, filename: up.filename, mime: up.mime, size: up.size,
      }).returning({ id: inventionDocuments.id });
    });
    documentId = created.id;
  } catch (error) {
    // If the database insert fails after the object upload, remove the unreferenced object.
    await storage().delete("private", key).catch(() => undefined);
    throw error;
  }

  await audit({ actorId: user.id, action: "invention.document_add", targetType: "invention", targetId: inv.id, ip });
  return { ok: true, id: documentId };
});

export const DELETE = authRoute(["inventor"], async ({ req, user, params, ip }) => {
  const inv = await ownedInvention(params.id, user.id);
  const documentId = parseId(req.nextUrl.searchParams.get("documentId") ?? undefined);
  const [d] = await db.select().from(inventionDocuments).where(and(eq(inventionDocuments.id, documentId), eq(inventionDocuments.inventionId, inv.id))).limit(1);
  if (!d) throw new ApiError(404, "not_found");
  await db.delete(inventionDocuments).where(eq(inventionDocuments.id, d.id));
  await storage().delete("private", d.storageKey).catch(() => undefined);
  await audit({ actorId: user.id, action: "invention.document_remove", targetType: "invention", targetId: inv.id, ip });
  return { ok: true };
});
