import { and, asc, desc, eq, gte, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import {
  domains, favorites, interests, inventionMedia, inventions, profiles, users, verifications,
} from "@/db/schema";
import { NEEDS, STAGES, type Locale, type Need, type Stage } from "@/lib/constants";
import { escapeLike } from "@/lib/services";
import { publicUrl } from "@/lib/storage";

export type Filters = {
  q?: string; country?: string; region?: string; domain?: string; stage?: string; need?: string; since?: string;
  partnership?: boolean; financing?: boolean; license?: boolean; sort?: "date" | "relevance" | "popularity"; page?: number;
  ids?: string[]; ownerId?: string;
};

export type CardItem = {
  id: string; slug: string; title: string; summary: string; country: string; region: string | null; stage: Stage;
  publishedAt: Date | null; domainName: string | null; domainSlug: string | null; imageUrl: string | null; needs: Need[];
  inventorName: string | null; verified: boolean; ipVerified: boolean; isDemo: boolean; views: number;
};

const NEED_COL = {
  financing: inventions.needsFinancing, partnership: inventions.needsPartnership, license: inventions.needsLicense,
  manufacturer: inventions.needsManufacturer, distributor: inventions.needsDistributor, research: inventions.needsResearch,
} as const;

export const needsOf = (r: {
  needsFinancing: boolean; needsPartnership: boolean; needsLicense: boolean; needsManufacturer: boolean; needsDistributor: boolean; needsResearch: boolean;
}): Need[] => NEEDS.filter((n) => r[`needs${n[0].toUpperCase()}${n.slice(1)}` as keyof typeof r]);

const mainKey = sql<string | null>`coalesce(${inventionMedia.storageKey}, (select im.storage_key from invention_media im where im.invention_id = ${inventions.id} and im.kind = 'image' order by im.position, im.created_at limit 1))`;

export const getDomains = cache(async (locale: Locale, includeInactive = false) => {
  const rows = await db.select().from(domains).where(includeInactive ? undefined : eq(domains.active, true)).orderBy(asc(domains.position), asc(domains.nameFr));
  return rows.map((d) => ({
    id: d.id, slug: d.slug, icon: d.icon, active: d.active,
    name: locale === "fr" ? d.nameFr : d.nameEn,
    description: (locale === "fr" ? d.descriptionFr : d.descriptionEn) ?? "",
  }));
});

export async function getBadges(inventionIds: string[]) {
  const map = new Map<string, { verified: boolean; ipVerified: boolean }>();
  if (!inventionIds.length) return map;
  const rows = await db.select({ id: verifications.inventionId, type: verifications.type }).from(verifications)
    .where(and(inArray(verifications.inventionId, inventionIds), eq(verifications.status, "approved"), inArray(verifications.type, ["invention", "intellectual_property"])));
  for (const r of rows) {
    if (!r.id) continue;
    const b = map.get(r.id) ?? { verified: false, ipVerified: false };
    if (r.type === "invention") b.verified = true; else b.ipVerified = true;
    map.set(r.id, b);
  }
  return map;
}

export async function getUserBadges(userIds: string[]) {
  const map = new Map<string, { identity: boolean; organization: boolean }>();
  if (!userIds.length) return map;
  const rows = await db.select({ id: verifications.userId, type: verifications.type }).from(verifications)
    .where(and(inArray(verifications.userId, userIds), eq(verifications.status, "approved"), inArray(verifications.type, ["identity", "organization"])));
  for (const r of rows) {
    const b = map.get(r.id) ?? { identity: false, organization: false };
    if (r.type === "identity") b.identity = true; else b.organization = true;
    map.set(r.id, b);
  }
  return map;
}

export async function searchInventions(f: Filters, pageSize = 12) {
  const conds: SQL[] = [eq(inventions.status, "published"), eq(users.status, "active")];
  if (f.ids) conds.push(f.ids.length ? inArray(inventions.id, f.ids) : sql`false`);
  if (f.ownerId) conds.push(eq(inventions.ownerId, f.ownerId));
  if (f.country) conds.push(eq(inventions.country, f.country));
  if (f.region) conds.push(eq(inventions.region, f.region));
  if (f.domain) conds.push(eq(domains.slug, f.domain));
  if (f.stage && (STAGES as readonly string[]).includes(f.stage)) conds.push(eq(inventions.stage, f.stage as Stage));
  if (f.need && f.need in NEED_COL) conds.push(eq(NEED_COL[f.need as Need], true));
  if (f.partnership) conds.push(eq(inventions.needsPartnership, true));
  if (f.financing) conds.push(eq(inventions.needsFinancing, true));
  if (f.license) conds.push(eq(inventions.needsLicense, true));
  const days = f.since ? Number(f.since) : 0;
  if (days > 0 && days <= 3650) conds.push(gte(inventions.publishedAt, new Date(Date.now() - days * 86_400_000)));

  const terms = (f.q ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 5).map((t) => t.slice(0, 60));
  const relevanceParts: SQL[] = [];
  for (const term of terms) {
    const p = `%${escapeLike(term)}%`;
    conds.push(or(ilike(inventions.title, p), ilike(inventions.summary, p), ilike(inventions.keywords, p), ilike(inventions.description, p), ilike(inventions.applicationField, p))!);
    relevanceParts.push(sql`(case when ${inventions.title} ilike ${p} then 5 else 0 end + case when ${inventions.keywords} ilike ${p} then 3 else 0 end + case when ${inventions.summary} ilike ${p} then 2 else 0 end + case when ${inventions.description} ilike ${p} then 1 else 0 end)`);
  }
  const relevance = relevanceParts.length ? sql.join(relevanceParts, sql` + `) : sql`0`;
  const popularity = sql`(${inventions.views} + 5 * (select count(*) from ${favorites} f where f.invention_id = ${inventions.id}) + 10 * (select count(*) from ${interests} i where i.invention_id = ${inventions.id}))`;

  const sort = f.sort === "popularity" ? "popularity" : f.sort === "relevance" && terms.length ? "relevance" : "date";
  const order = sort === "popularity" ? [desc(popularity), desc(inventions.publishedAt)]
    : sort === "relevance" ? [desc(relevance), desc(inventions.publishedAt)] : [desc(inventions.publishedAt), desc(inventions.createdAt)];

  const where = and(...conds);
  const base = db.select({ n: sql<number>`count(*)::int` }).from(inventions)
    .innerJoin(users, eq(users.id, inventions.ownerId)).leftJoin(domains, eq(domains.id, inventions.domainId)).where(where);
  const [{ n: total }] = await base;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(f.page ?? 1) || 1), pages);

  const rows = await db.select({
    i: inventions, domainFr: domains.nameFr, domainEn: domains.nameEn, domainSlug: domains.slug,
    ownerName: users.name, showName: profiles.showName, key: mainKey,
  }).from(inventions)
    .innerJoin(users, eq(users.id, inventions.ownerId))
    .leftJoin(profiles, eq(profiles.userId, inventions.ownerId))
    .leftJoin(domains, eq(domains.id, inventions.domainId))
    .leftJoin(inventionMedia, eq(inventionMedia.id, inventions.mainMediaId))
    .where(where).orderBy(...order).limit(pageSize).offset((page - 1) * pageSize);

  const badges = await getBadges(rows.map((r) => r.i.id));
  return { items: rows.map((r) => toCard(r, badges, "fr")), rawRows: rows, total, page, pages, pageSize };
}

type CardRow = {
  i: typeof inventions.$inferSelect; domainFr: string | null; domainEn: string | null; domainSlug: string | null;
  ownerName: string; showName: boolean | null; key: string | null;
};
function toCard(r: CardRow, badges: Map<string, { verified: boolean; ipVerified: boolean }>, _l: string): CardItem {
  void _l;
  const b = badges.get(r.i.id);
  return {
    id: r.i.id, slug: r.i.slug, title: r.i.title, summary: r.i.summary, country: r.i.country, region: r.i.region, stage: r.i.stage,
    publishedAt: r.i.publishedAt, domainName: r.domainFr, domainSlug: r.domainSlug, imageUrl: publicUrl(r.key), needs: needsOf(r.i),
    inventorName: r.showName ? r.ownerName : null, verified: b?.verified ?? false, ipVerified: b?.ipVerified ?? false,
    isDemo: r.i.isDemo, views: r.i.views,
  };
}

/** Same as searchInventions but with domain names localised. */
export async function searchLocalized(f: Filters, locale: Locale, pageSize = 12) {
  const res = await searchInventions(f, pageSize);
  const items = res.items.map((it, idx) => {
    const r = res.rawRows[idx];
    return { ...it, domainName: locale === "fr" ? r.domainFr : r.domainEn };
  });
  return { ...res, items };
}

export async function recentInventions(locale: Locale, n = 6) {
  return (await searchLocalized({ sort: "date" }, locale, n)).items;
}

export async function publicStats() {
  const [r] = await db.execute<{ inventions: number; countries: number; inventors: number; investors: number; partners: number }>(sql`
    select
      (select count(*)::int from inventions i join users u on u.id = i.owner_id where i.status = 'published' and u.status = 'active') as inventions,
      (select count(distinct i.country)::int from inventions i join users u on u.id = i.owner_id where i.status = 'published' and u.status = 'active') as countries,
      (select count(*)::int from users where role = 'inventor' and status = 'active') as inventors,
      (select count(*)::int from users where role = 'investor' and status = 'active') as investors,
      (select count(*)::int from users where role = 'partner' and status = 'active') as partners`)
    .then((x) => x.rows);
  return r;
}

export type Viewer = { id: string; role: string } | null;

/** Loads an invention for a viewer. Detail fields are only returned for authenticated viewers (enforced here, not in the UI). */
export async function getInventionForViewer(slug: string, viewer: Viewer, locale: Locale) {
  const [row] = await db.select({
    i: inventions, domainFr: domains.nameFr, domainEn: domains.nameEn, domainSlug: domains.slug,
    ownerName: users.name, ownerStatus: users.status, showName: profiles.showName, profile: profiles,
  }).from(inventions)
    .innerJoin(users, eq(users.id, inventions.ownerId))
    .leftJoin(profiles, eq(profiles.userId, inventions.ownerId))
    .leftJoin(domains, eq(domains.id, inventions.domainId))
    .where(eq(inventions.slug, slug)).limit(1);
  if (!row) return null;
  const isOwner = viewer?.id === row.i.ownerId;
  const isAdmin = viewer?.role === "admin";
  const visible = row.i.status === "published" && row.ownerStatus === "active";
  if (!visible && !isOwner && !isAdmin) return null;

  const media = await db.select().from(inventionMedia).where(eq(inventionMedia.inventionId, row.i.id)).orderBy(asc(inventionMedia.position), asc(inventionMedia.createdAt));
  const badges = (await getBadges([row.i.id])).get(row.i.id);
  const i = row.i;
  const pub = {
    id: i.id, slug: i.slug, title: i.title, summary: i.summary, country: i.country, region: i.region, city: i.city, stage: i.stage,
    status: i.status, publishedAt: i.publishedAt, isDemo: i.isDemo, ownerId: i.ownerId, needs: needsOf(i),
    domainName: locale === "fr" ? row.domainFr : row.domainEn, domainSlug: row.domainSlug,
    media: media.map((m) => ({ id: m.id, kind: m.kind, url: publicUrl(m.storageKey), videoUrl: m.videoUrl, caption: m.caption, isMain: m.id === i.mainMediaId })),
    verified: badges?.verified ?? false, ipVerified: badges?.ipVerified ?? false,
    inventorName: row.showName || viewer ? row.ownerName : null,
  };
  const detail = viewer
    ? {
        description: i.description, problem: i.problem, solution: i.solution, technicalSpecs: i.technicalSpecs, applicationField: i.applicationField,
        keywords: i.keywords, needsDetails: i.needsDetails, financingAmountUsd: i.financingAmountUsd, licenseTerms: i.licenseTerms,
        ipDeclaration: i.ipDeclaration,
        inventor: { id: i.ownerId, name: row.ownerName, organization: row.profile?.organization ?? null, country: row.profile?.country ?? null, headline: row.profile?.headline ?? null, bio: row.profile?.bio ?? null },
      }
    : null;
  return { pub, detail, isOwner, isAdmin, moderationNote: isOwner || isAdmin ? i.moderationNote : null };
}
