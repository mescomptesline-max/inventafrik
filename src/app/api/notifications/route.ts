import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { authRoute, readJson } from "@/lib/api";
import { unreadCount } from "@/lib/services";

export const dynamic = "force-dynamic";

export const GET = authRoute(true, async ({ user }) => ({
  unread: await unreadCount(user.id),
  notifications: await db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(50),
}));

// Mark one (id) or all notifications as read — scoped to the session user.
export const POST = authRoute(true, async ({ req, user }) => {
  const { id } = await readJson(req, z.object({ id: z.string().uuid().optional() }));
  await db.update(notifications).set({ readAt: new Date() })
    .where(and(eq(notifications.userId, user.id), id ? eq(notifications.id, id) : undefined));
  return { ok: true };
});
