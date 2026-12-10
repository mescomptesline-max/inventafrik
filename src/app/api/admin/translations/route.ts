import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { translationOverrides } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { LOCALES } from "@/lib/constants";
import { dictionaries, invalidateOverrides } from "@/lib/i18n";
import { audit } from "@/lib/services";

export const dynamic = "force-dynamic";

const base = z.object({ locale: z.enum(LOCALES), key: z.string().trim().min(1).max(100) });

export const PUT = authRoute(["admin"], async ({ req, user, ip }) => {
  const d = await readJson(req, base.extend({ value: z.string().trim().min(1).max(5000) }));
  if (!(d.key in dictionaries[d.locale])) throw new ApiError(400, "validation", { key: "invalid_field" });
  await db.insert(translationOverrides).values(d).onConflictDoUpdate({ target: [translationOverrides.locale, translationOverrides.key], set: { value: d.value, updatedAt: new Date() } });
  invalidateOverrides();
  await audit({ actorId: user.id, action: "admin.translation.set", targetType: "translation", targetId: `${d.locale}:${d.key}`, ip });
  return { ok: true };
});

export const DELETE = authRoute(["admin"], async ({ req, user, ip }) => {
  const d = await readJson(req, base);
  await db.delete(translationOverrides).where(and(eq(translationOverrides.locale, d.locale), eq(translationOverrides.key, d.key)));
  invalidateOverrides();
  await audit({ actorId: user.id, action: "admin.translation.reset", targetType: "translation", targetId: `${d.locale}:${d.key}`, ip });
  return { ok: true };
});
