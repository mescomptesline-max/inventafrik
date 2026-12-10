import { and, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { conversationParticipants as cp, conversations, interests, inventions, messages, proposals, users } from "@/db/schema";
import { ApiError, authRoute, json, readJson } from "@/lib/api";
import { listConversations } from "@/lib/messaging";
import { hit } from "@/lib/rate-limit";
import { notify } from "@/lib/services";
import { newConversationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = authRoute(true, async ({ req, user }) => ({
  conversations: await listConversations(user.id, req.nextUrl.searchParams.get("q") ?? undefined),
}));

/**
 * Start (or continue) a conversation.
 *  - investor/partner → inventor, about a PUBLISHED invention (inventionId)
 *  - inventor → a user who showed interest / sent a proposal on one of their inventions (userId)
 */
export const POST = authRoute(["inventor", "investor", "partner"], async ({ req, user }) => {
  const rl = await hit(`msg:${user.id}`, 60, 600);
  if (!rl.allowed) throw new ApiError(429, "rate_limited", { retryAfter: String(rl.retryAfter) });
  const d = await readJson(req, newConversationSchema);

  let targetId: string, inventionId: string | null = null;
  if (d.inventionId) {
    if (user.role === "inventor") throw new ApiError(403, "forbidden");
    const [inv] = await db.select().from(inventions).where(and(eq(inventions.id, d.inventionId), eq(inventions.status, "published"))).limit(1);
    if (!inv || inv.ownerId === user.id) throw new ApiError(404, "not_found");
    targetId = inv.ownerId; inventionId = inv.id;
  } else if (d.userId) {
    if (user.role !== "inventor" || d.userId === user.id) throw new ApiError(403, "forbidden");
    const [i] = await db.select({ id: interests.id }).from(interests).innerJoin(inventions, eq(inventions.id, interests.inventionId))
      .where(and(eq(inventions.ownerId, user.id), eq(interests.fromUserId, d.userId))).limit(1);
    const [p] = i ? [i] : await db.select({ id: proposals.id }).from(proposals).where(and(eq(proposals.toUserId, user.id), eq(proposals.fromUserId, d.userId))).limit(1);
    if (!p) throw new ApiError(403, "forbidden");
    targetId = d.userId;
  } else throw new ApiError(400, "bad_request");

  const [target] = await db.select({ id: users.id, status: users.status }).from(users).where(eq(users.id, targetId)).limit(1);
  if (!target || target.status !== "active") throw new ApiError(404, "not_found");

  const [existing] = await db.select({ id: conversations.id }).from(conversations)
    .innerJoin(cp, eq(cp.conversationId, conversations.id))
    .where(and(eq(cp.userId, user.id), inventionId ? eq(conversations.inventionId, inventionId) : isNull(conversations.inventionId),
      sql`exists (select 1 from conversation_participants o where o.conversation_id = ${conversations.id} and o.user_id = ${targetId})`))
    .limit(1);

  let conversationId = existing?.id;
  if (!conversationId) {
    const [c] = await db.insert(conversations).values({ inventionId }).returning({ id: conversations.id });
    conversationId = c.id;
    await db.insert(cp).values([{ conversationId, userId: user.id, lastReadAt: new Date() }, { conversationId, userId: targetId }]);
  }
  await db.insert(messages).values({ conversationId, senderId: user.id, body: d.body });
  await db.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, conversationId));
  await db.update(cp).set({ lastReadAt: new Date() }).where(and(eq(cp.conversationId, conversationId), eq(cp.userId, user.id)));
  await notify(targetId, "message_received", { name: user.name }, `/dashboard/messages/${conversationId}`);
  void or;
  return json({ ok: true, id: conversationId }, 201);
});
