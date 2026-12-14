import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { ROLES } from "@/lib/constants";
import { parseId } from "@/lib/guards";
import { audit, notify } from "@/lib/services";

export const dynamic = "force-dynamic";

const schema = z.object({
  action: z.enum(["suspend", "reactivate", "activate", "set_role", "notice"]),
  role: z.enum(ROLES).optional(),
  text: z.string().trim().min(1).max(500).optional(),
});

// Legacy PostgreSQL route: revokes the target's PostgreSQL sessions (sessions.user_id).
// It does NOT revoke D1 Worker sessions; porting admin user management to the Worker is a
// later slice. Until then this only affects legacy accounts, exactly like the rest of this route.
async function destroyAllSessions(userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

// Roles are re-checked server-side on every call: only an existing admin can ever grant a role.
export const PATCH = authRoute(["admin"], async ({ req, user, params, ip }) => {
  const id = parseId(params.id);
  const d = await readJson(req, schema);
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) throw new ApiError(404, "not_found");
  if (d.action !== "notice" && target.id === user.id) throw new ApiError(400, "bad_request");

  if (d.action === "suspend") {
    await db.update(users).set({ status: "suspended" }).where(eq(users.id, id));
    await destroyAllSessions(id);
  } else if (d.action === "reactivate" || d.action === "activate") {
    await db.update(users).set({ status: "active" }).where(eq(users.id, id));
  } else if (d.action === "set_role") {
    if (!d.role) throw new ApiError(400, "validation", { role: "invalid_field" });
    await db.update(users).set({ role: d.role }).where(eq(users.id, id));
    await destroyAllSessions(id); // force re-login with the new privileges
  } else {
    if (!d.text) throw new ApiError(400, "validation", { text: "invalid_field" });
    await notify(id, "admin_notice", { text: d.text });
  }
  await audit({ actorId: user.id, action: `admin.user.${d.action}`, targetType: "user", targetId: id, meta: { role: d.role, from: target.role, status: target.status }, ip });
  return { ok: true };
});
