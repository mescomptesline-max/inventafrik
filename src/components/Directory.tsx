import Link from "next/link";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { BadgeCheck, MapPin } from "lucide-react";
import { db } from "@/db";
import { profiles, users } from "@/db/schema";
import { getUserBadges } from "@/lib/catalog";
import { countryName, type Role } from "@/lib/constants";
import { getT } from "@/lib/i18n";
import { escapeLike, initials } from "@/lib/services";
import { publicUrl } from "@/lib/storage";
import { EmptyState, PageHeader, Pagination } from "./ui";

/** Public directory of members who explicitly opted in (profiles.public_profile). */
export async function Directory({ role, page, q }: { role: Role; page: number; q?: string }) {
  const { t, locale } = await getT();
  const size = 18;
  const conds = [eq(users.role, role), eq(users.status, "active"), eq(profiles.publicProfile, true)];
  if (q) {
    const p = `%${escapeLike(q.slice(0, 80))}%`;
    conds.push(or(ilike(users.name, p), ilike(profiles.organization, p))!);
  }
  const where = and(...conds);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users).innerJoin(profiles, eq(profiles.userId, users.id)).where(where);
  const pages = Math.max(1, Math.ceil(n / size));
  const cur = Math.min(Math.max(1, page || 1), pages);
  const rows = await db.select({
    id: users.id, name: users.name, p: profiles,
    count: sql<number>`(select count(*)::int from inventions i where i.owner_id = ${users.id} and i.status = 'published')`,
  }).from(users).innerJoin(profiles, eq(profiles.userId, users.id)).where(where).orderBy(desc(users.createdAt)).limit(size).offset((cur - 1) * size);
  const badges = await getUserBadges(rows.map((r) => r.id));
  const key = role === "inventor" ? "inventors" : role === "investor" ? "investors" : "partners";
  const join = role === "inventor" ? t("dir.joinInventor") : role === "investor" ? t("dir.joinInvestor") : t("dir.joinPartner");

  return (
    <div className="container-x py-10 sm:py-14">
      <PageHeader title={t(`dir.${key}.title` as "dir.inventors.title")} subtitle={t(`dir.${key}.subtitle` as "dir.inventors.subtitle")} actions={<Link href={`/register?role=${role}`} className="btn-accent btn-sm">{join}</Link>} />
      <form method="get" className="mb-8 flex max-w-lg gap-2">
        <input name="q" defaultValue={q} className="input" placeholder={t("common.search")} aria-label={t("common.search")} />
        <button className="btn-primary">{t("common.search")}</button>
      </form>
      {rows.length ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => {
            const b = badges.get(r.id);
            const avatar = publicUrl(r.p.avatarKey);
            return (
              <Link key={r.id} href={`/members/${r.id}`} className="card card-hover flex flex-col gap-3 p-6">
                <div className="flex items-center gap-4">
                  {avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatar} alt="" className="size-14 rounded-full object-cover" loading="lazy" />
                  ) : <span className="grid size-14 place-items-center rounded-full bg-brand text-lg font-bold text-white">{initials(r.name)}</span>}
                  <div className="min-w-0">
                    <p className="truncate font-bold text-brand">{r.name}</p>
                    {r.p.organization && <p className="truncate text-sm text-muted">{r.p.organization}</p>}
                  </div>
                </div>
                {r.p.country && <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted"><MapPin className="size-3.5" aria-hidden />{[r.p.city, countryName(r.p.country, locale)].filter(Boolean).join(", ")}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {r.p.partnerType && <span className="badge">{t.d("partner", r.p.partnerType)}</span>}
                  {r.p.investorType && <span className="badge">{t.d("investor", r.p.investorType)}</span>}
                  {role === "inventor" && <span className="badge-green">{r.count} {t("dir.inventions").toLowerCase()}</span>}
                  {(b?.identity || b?.organization) && <span className="badge-gold"><BadgeCheck className="size-3.5" aria-hidden />{t("common.verifiedBadge")}</span>}
                </div>
                {r.p.headline && <p className="line-clamp-2 text-sm text-ink/75">{r.p.headline}</p>}
              </Link>
            );
          })}
        </div>
      ) : <EmptyState title={t("dir.empty")} action={<Link href={`/register?role=${role}`} className="btn-accent btn-sm">{join}</Link>} />}
      <Pagination page={cur} pages={pages} path={`/${key}`} params={{ q }} labels={{ prev: t("common.previous"), next: t("common.next"), page: t("common.page"), of: t("common.of") }} />
    </div>
  );
}
