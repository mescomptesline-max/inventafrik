import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { json, publicRoute, readJson } from "@/lib/api";
import { LOCALES } from "@/lib/constants";
import { LOCALE_COOKIE } from "@/lib/i18n/core";

export const dynamic = "force-dynamic";

export const POST = publicRoute(async ({ req, user }) => {
  const { locale } = await readJson(req, z.object({ locale: z.enum(LOCALES) }));
  if (user) await db.update(users).set({ locale }).where(eq(users.id, user.id));
  const res = json({ ok: true, locale });
  res.cookies.set(LOCALE_COOKIE, locale, { path: "/", sameSite: "lax", maxAge: 31_536_000 });
  return res;
});
