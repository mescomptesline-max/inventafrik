import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { conversationParticipants as cp, conversations, messageAttachments, messages } from "@/db/schema";
import { ApiError, authRoute, formString, json, readForm } from "@/lib/api";
import { ATTACH_MIME, MAX_DOC_BYTES } from "@/lib/constants";
import { parseId } from "@/lib/guards";
import { isParticipant, loadThread } from "@/lib/messaging";
import { hit } from "@/lib/rate-limit";
import { notify } from "@/lib/services";
import { storage } from "@/lib/storage";
import { newKey, validateUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

// Non-participants (including admins) get 404: conversations are private.
export const GET = authRoute(true, async ({ req, user, params }) => {
  const id = parseId(params.id);
  if (!(await isParticipant(id, user.id))) throw new ApiError(404, "not_found");
  const afterRaw = req.nextUrl.searchParams.get("after");
  const after = afterRaw && !Number.isNaN(Date.parse(afterRaw)) ? new Date(afterRaw) : undefined;
  return loadThread(id, user.id, after);
});

export const POST = authRoute(true, async ({ req, user, params }) => {
  const id = parseId(params.id);
  if (!(await isParticipant(id, user.id))) throw new ApiError(404, "not_found");
  const rl = await hit(`msg:${user.id}`, 60, 600);
  if (!rl.allowed) throw new ApiError(429, "rate_limited", { retryAfter: String(rl.retryAfter) });
  const fd = await readForm(req);
  const body = (formString(fd, "body") ?? "").trim().slice(0, 5000);
  const file = fd.get("file");
  const hasFile = file instanceof File && file.size > 0;
  if (!body && !hasFile) throw new ApiError(400, "validation", { body: "invalid_field" });

  const up = hasFile ? await validateUpload(file, ATTACH_MIME, MAX_DOC_BYTES) : null;
  const [m] = await db.insert(messages).values({ conversationId: id, senderId: user.id, body }).returning({ id: messages.id });
  if (up) {
    const key = newKey(`attachments/${id}`, up.ext);
    await storage().put("private", key, up.buffer, up.mime);
    await db.insert(messageAttachments).values({ messageId: m.id, storageKey: key, filename: up.filename, mime: up.mime, size: up.size });
  }
  await db.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, id));
  await db.update(cp).set({ lastReadAt: new Date() }).where(and(eq(cp.conversationId, id), eq(cp.userId, user.id)));
  const [other] = await db.select({ userId: cp.userId }).from(cp).where(and(eq(cp.conversationId, id), ne(cp.userId, user.id))).limit(1);
  if (other) await notify(other.userId, "message_received", { name: user.name }, `/dashboard/messages/${id}`);
  return json({ ok: true, id: m.id }, 201);
});
