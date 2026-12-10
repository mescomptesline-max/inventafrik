import { and, asc, desc, eq, gt, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { conversationParticipants as cp, conversations, inventions, messageAttachments, messages, users } from "@/db/schema";
import { escapeLike } from "@/lib/services";

/** Conversations of ONE user (membership is enforced in the query), with unread counts and optional search. */
export async function listConversations(userId: string, q?: string, limit = 50) {
  const other = db.select({ cid: cp.conversationId, uid: cp.userId }).from(cp).where(ne(cp.userId, userId)).as("other");
  const conds = [eq(cp.userId, userId)];
  const term = q?.trim().slice(0, 80);
  if (term) {
    const p = `%${escapeLike(term)}%`;
    conds.push(or(
      ilike(users.name, p), ilike(conversations.subject, p), ilike(inventions.title, p),
      sql`exists (select 1 from ${messages} m where m.conversation_id = ${conversations.id} and m.body ilike ${p})`,
    )!);
  }
  return db.select({
    id: conversations.id,
    subject: conversations.subject,
    inventionTitle: inventions.title,
    otherId: users.id,
    otherName: users.name,
    lastMessageAt: conversations.lastMessageAt,
    lastBody: sql<string | null>`(select m.body from messages m where m.conversation_id = ${conversations.id} order by m.created_at desc limit 1)`,
    unread: sql<number>`(select count(*)::int from messages m where m.conversation_id = ${conversations.id} and m.sender_id <> ${userId} and (${cp.lastReadAt} is null or m.created_at > ${cp.lastReadAt}))`,
  }).from(cp)
    .innerJoin(conversations, eq(conversations.id, cp.conversationId))
    .innerJoin(other, eq(other.cid, conversations.id))
    .innerJoin(users, eq(users.id, other.uid))
    .leftJoin(inventions, eq(inventions.id, conversations.inventionId))
    .where(and(...conds)).orderBy(desc(conversations.lastMessageAt)).limit(limit);
}

export async function isParticipant(conversationId: string, userId: string) {
  const [r] = await db.select({ c: cp.conversationId }).from(cp).where(and(eq(cp.conversationId, conversationId), eq(cp.userId, userId))).limit(1);
  return Boolean(r);
}

export async function unreadMessagesCount(userId: string): Promise<number> {
  const [r] = await db.select({
    n: sql<number>`count(*)::int`,
  }).from(messages)
    .innerJoin(cp, and(eq(cp.conversationId, messages.conversationId), eq(cp.userId, userId)))
    .where(and(ne(messages.senderId, userId), sql`(${cp.lastReadAt} is null or ${messages.createdAt} > ${cp.lastReadAt})`));
  return r?.n ?? 0;
}

export async function loadThread(conversationId: string, userId: string, after?: Date) {
  const rows = await db.select().from(messages)
    .where(and(eq(messages.conversationId, conversationId), after ? gt(messages.createdAt, after) : undefined))
    .orderBy(asc(messages.createdAt)).limit(500);
  const atts = rows.length ? await db.select().from(messageAttachments).where(inArray(messageAttachments.messageId, rows.map((r) => r.id))) : [];
  const [other] = await db.select({ lastReadAt: cp.lastReadAt }).from(cp).where(and(eq(cp.conversationId, conversationId), ne(cp.userId, userId))).limit(1);
  return {
    otherLastReadAt: other?.lastReadAt ?? null,
    messages: rows.map((m) => ({
      id: m.id, body: m.body, mine: m.senderId === userId, createdAt: m.createdAt,
      attachments: atts.filter((a) => a.messageId === m.id).map((a) => ({ id: a.id, filename: a.filename, size: a.size, mime: a.mime })),
    })),
  };
}
