import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { sha256, SESSION_COOKIE } from "@/lib/auth";
import { hashPassword, passwordIssue, verifyPassword } from "@/lib/password";
import { hit } from "@/lib/rate-limit";
import { audit } from "@/lib/services";
import { passwordChangeSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const POST = authRoute(true, async ({ req, user, ip }) => {
  const rl = await hit(`pwchange:${user.id}`, 5, 900);
  if (!rl.allowed) throw new ApiError(429, "rate_limited", { retryAfter: String(rl.retryAfter) });
  const data = await readJson(req, passwordChangeSchema);
  if (passwordIssue(data.newPassword)) throw new ApiError(400, "validation", { newPassword: "invalid_field" });
  const [row] = await db.select({ h: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
  if (!row || !(await verifyPassword(row.h, data.currentPassword))) throw new ApiError(400, "validation", { currentPassword: "invalid_field" });
  await db.update(users).set({ passwordHash: await hashPassword(data.newPassword) }).where(eq(users.id, user.id));
  // revoke every other session
  const current = req.cookies.get(SESSION_COOKIE)?.value;
  if (current) await db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.id, sha256(current))));
  await audit({ actorId: user.id, action: "auth.password_changed", targetType: "user", targetId: user.id, ip });
  return { ok: true };
});
