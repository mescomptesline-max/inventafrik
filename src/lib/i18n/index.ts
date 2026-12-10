import { cookies, headers } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import { translationOverrides } from "@/db/schema";
import type { Locale } from "@/lib/constants";
import { LOCALE_COOKIE, makeT, pickLocale } from "./core";

export * from "./core";

/** Admin-managed translation overrides. Loaded once per request (React cache) so changes apply immediately on every instance. */
export const loadOverrides = cache(async (): Promise<Record<string, Record<string, string>>> => {
  const map: Record<string, Record<string, string>> = {};
  try {
    const rows = await db.select().from(translationOverrides);
    for (const r of rows) (map[r.locale] ??= {})[r.key] = r.value;
  } catch {
    /* table not available yet: fall back to bundled dictionaries */
  }
  return map;
});
export function invalidateOverrides() {
  /* no process-level cache anymore — kept for API compatibility */
}

export const getLocale = cache(async (): Promise<Locale> => {
  const c = await cookies();
  const h = await headers();
  return pickLocale(c.get(LOCALE_COOKIE)?.value, h.get("accept-language"));
});

export async function getT() {
  const locale = await getLocale();
  const overrides = (await loadOverrides())[locale];
  return { t: makeT(locale, overrides), locale };
}

export async function tFor(locale: Locale) {
  return makeT(locale, (await loadOverrides())[locale]);
}
