import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  conversationParticipants, inventionDocuments, messageAttachments, messages, proposals, verificationDocuments, verifications,
} from "@/db/schema";
import { ApiError, authRoute } from "@/lib/api";
import { parseId } from "@/lib/guards";
import { audit } from "@/lib/services";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

type FileRef = { key: string; filename: string; mime: string };

/**
 * Single gateway to every PRIVATE file. Authentication + authorisation are checked on each request and
 * the storage key is never exposed to clients: they only know the database id.
 * Unauthorised and non-existent resources both return 404 (no information leak).
 */
export const GET = authRoute(true, async ({ user, params, ip }) => {
  const id = parseId(params.id);
  let ref: FileRef | null = null;

  if (params.kind === "document") {
    const [d] = await db.select().from(inventionDocuments).where(eq(inventionDocuments.id, id)).limit(1);
    if (d) {
      let allowed = d.ownerId === user.id;
      if (!allowed && user.role === "admin") {
        allowed = true;
        await audit({ actorId: user.id, action: "file.admin_access", targetType: "invention_document", targetId: id, ip });
      }
      if (!allowed) {
        // counterparties whose proposal on this invention was accepted by the owner
        const [p] = await db.select({ id: proposals.id }).from(proposals).where(and(eq(proposals.inventionId, d.inventionId), eq(proposals.fromUserId, user.id), eq(proposals.status, "accepted"))).limit(1);
        allowed = Boolean(p);
      }
      if (allowed) ref = { key: d.storageKey, filename: d.filename, mime: d.mime };
    }
  } else if (params.kind === "attachment") {
    const [a] = await db.select({ a: messageAttachments, conv: messages.conversationId }).from(messageAttachments)
      .innerJoin(messages, eq(messages.id, messageAttachments.messageId)).where(eq(messageAttachments.id, id)).limit(1);
    if (a) {
      const [cp] = await db.select().from(conversationParticipants).where(and(eq(conversationParticipants.conversationId, a.conv), eq(conversationParticipants.userId, user.id))).limit(1);
      if (cp) ref = { key: a.a.storageKey, filename: a.a.filename, mime: a.a.mime }; // participants only — admins included are NOT allowed
    }
  } else if (params.kind === "verification") {
    const [r] = await db.select({ d: verificationDocuments, owner: verifications.userId }).from(verificationDocuments)
      .innerJoin(verifications, eq(verifications.id, verificationDocuments.verificationId)).where(eq(verificationDocuments.id, id)).limit(1);
    if (r && (r.owner === user.id || user.role === "admin")) {
      if (r.owner !== user.id) await audit({ actorId: user.id, action: "file.admin_access", targetType: "verification_document", targetId: id, ip });
      ref = { key: r.d.storageKey, filename: r.d.filename, mime: r.d.mime };
    }
  } else throw new ApiError(404, "not_found");

  if (!ref) throw new ApiError(404, "not_found");
  const obj = await storage().get("private", ref.key);
  if (!obj) throw new ApiError(404, "not_found");
  return new Response(new Uint8Array(obj.body), {
    headers: {
      "Content-Type": ref.mime,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(ref.filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Cache-Control": "private, no-store",
    },
  });
});
