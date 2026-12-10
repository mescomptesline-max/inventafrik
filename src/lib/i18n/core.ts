// Pure i18n helpers (no Next.js dependency) — usable from tests, API routes and components.
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/constants";
import { en } from "./en";
import { fr, type DictKey } from "./fr";

export type { DictKey };
// To add a language: create <code>.ts typed Record<DictKey,string>, register it here and in LOCALES.
export const dictionaries: Record<Locale, Record<DictKey, string>> = { fr, en };
export const LOCALE_COOKIE = "ia_locale";

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>,
  overrides?: Record<string, string>,
): string {
  const dict = dictionaries[locale] as Record<string, string>;
  const base = overrides?.[key] ?? dict[key] ?? (dictionaries[DEFAULT_LOCALE] as Record<string, string>)[key] ?? key;
  if (!params) return base;
  return base.replace(/\{(\w+)\}/g, (_, k: string) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}

export type TFn = ((key: DictKey, params?: Record<string, string | number>) => string) & {
  /** Dynamic lookup, e.g. t.d("stage", "concept") → stage.concept */
  d: (prefix: string, value: string | null | undefined, params?: Record<string, string | number>) => string;
};

export function makeT(locale: Locale, overrides?: Record<string, string>): TFn {
  const fn = ((key: DictKey, params?: Record<string, string | number>) => translate(locale, key, params, overrides)) as TFn;
  fn.d = (prefix, value, params) => (value ? translate(locale, `${prefix}.${value}`, params, overrides) : "");
  return fn;
}

export function pickLocale(cookieValue: string | undefined | null, acceptLanguage: string | undefined | null): Locale {
  if (isLocale(cookieValue)) return cookieValue;
  const first = acceptLanguage?.split(",")[0]?.trim().slice(0, 2).toLowerCase();
  return isLocale(first) ? first : DEFAULT_LOCALE;
}
