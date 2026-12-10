import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { contents } from "@/db/schema";
import type { Locale } from "@/lib/constants";

export async function getPublishedContent(slug: string, locale: Locale) {
  const [c] = await db.select().from(contents).where(and(eq(contents.slug, slug), eq(contents.published, true))).limit(1);
  if (!c) return null;
  return { id: c.id, kind: c.kind, slug: c.slug, title: locale === "fr" ? c.titleFr : c.titleEn, body: (locale === "fr" ? c.bodyFr : c.bodyEn) || (locale === "fr" ? c.bodyEn : c.bodyFr), publishedAt: c.publishedAt };
}

export async function listPublishedContents(locale: Locale, limit = 20, kinds: string[] = ["news", "opportunity"]) {
  const rows = await db.select().from(contents).where(and(eq(contents.published, true), inArray(contents.kind, kinds))).orderBy(desc(contents.publishedAt)).limit(limit);
  return rows.map((c) => ({ id: c.id, kind: c.kind, slug: c.slug, title: locale === "fr" ? c.titleFr : c.titleEn, body: locale === "fr" ? c.bodyFr : c.bodyEn, publishedAt: c.publishedAt }));
}
