import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { conversationParticipants as cp } from "@/db/schema";
import { ApiError, authRoute } from "@/lib/api";
import { parseId } from "@/lib/guards";
import { isParticipant } from "@/lib/messaging";

export const dynamic = "force-dynamic";

export const POST = authRoute(true, async ({ user, params }) => {
  const id = parseId(params.id);
  if (!(await isParticipant(id, user.id))) throw new ApiError(404, "not_found");
  await db.update(cp).set({ lastReadAt: new Date() }).where(and(eq(cp.conversationId, id), eq(cp.userId, user.id)));
  return { ok: true };
});
