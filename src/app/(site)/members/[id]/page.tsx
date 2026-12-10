import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { BadgeCheck, Globe, MapPin } from "lucide-react";
import { db } from "@/db";
import { profiles, users } from "@/db/schema";
import { InventionCard } from "@/components/InventionCard";
import { getSessionUser } from "@/lib/auth";
import { getDomains, getUserBadges, searchLocalized } from "@/lib/catalog";
import { countryName } from "@/lib/constants";
import { getT } from "@/lib/i18n";
import { fmtUsd, initials } from "@/lib/services";
import { publicUrl } from "@/lib/storage";
import { uuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { t, locale } = await getT();
  const viewer = await getSessionUser();
  const [row] = await db.select({ u: users, p: profiles }).from(users).innerJoin(profiles, eq(profiles.userId, users.id)).where(eq(users.id, id)).limit(1);
  if (!row || row.u.role === "admin") notFound();
  const self = viewer?.id === id || viewer?.role === "admin";
  // Hidden unless the member opted into a public profile (or the viewer is the member / an admin).
  if (!self && !(row.p.publicProfile && row.u.status === "active")) notFound();
  const { p, u } = row;
  const badges = (await getUserBadges([id])).get(id);
  const avatar = publicUrl(p.avatarKey);
  const items = u.role === "inventor" ? (await searchLocalized({ ownerId: id }, locale, 50)).items : [];
  const domainNames = new Map((await getDomains(locale, true)).map((d) => [d.slug, d.name]));
  return (
    <div className="container-x py-10 sm:py-14">
      <div className="card flex flex-col gap-6 p-6 sm:flex-row sm:p-8">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" className="size-28 rounded-2xl object-cover" />
        ) : <span className="grid size-28 place-items-center rounded-2xl bg-brand text-3xl font-bold text-white">{initials(u.name)}</span>}
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl">{u.name}</h1>
            <span className="badge">{t.d("role", u.role)}</span>
            {(badges?.identity || badges?.organization) && <span className="badge-gold"><BadgeCheck className="size-3.5" aria-hidden />{t("common.verifiedBadge")}</span>}
          </div>
          {p.headline && <p className="font-semibold text-ink/80">{p.headline}</p>}
          <div className="flex flex-wrap gap-4 text-sm text-muted">
            {p.organization && <span>{p.organization}</span>}
            {p.country && <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{[p.city, countryName(p.country, locale)].filter(Boolean).join(", ")}</span>}
            {p.website && <a href={p.website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-brand hover:underline"><Globe className="size-4" aria-hidden />{new URL(p.website).hostname}</a>}
          </div>
          {p.bio && <p className="prose-x">{p.bio}</p>}
        </div>
      </div>

      {(p.experience || p.investorType || p.partnerType || p.services || p.capabilities) && (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {p.experience && <div className="card p-6"><h2 className="mb-2 text-lg">{t("prof.experience")}</h2><p className="prose-x">{p.experience}</p></div>}
          {u.role === "investor" && (
            <div className="card space-y-3 p-6">
              {p.investorType && <p><span className="badge">{t.d("investor", p.investorType)}</span></p>}
              {(p.investMinUsd || p.investMaxUsd) && <p className="text-sm"><b className="text-brand">{t("dir.ranges")} :</b> {fmtUsd(p.investMinUsd, locale)} – {fmtUsd(p.investMaxUsd, locale)}</p>}
              {p.sectors.length > 0 && <p className="text-sm"><b className="text-brand">{t("dir.sectors")} :</b> {p.sectors.map((x) => domainNames.get(x) ?? x).join(", ")}</p>}
              {p.targetCountries.length > 0 && <p className="text-sm"><b className="text-brand">{t("dir.countries")} :</b> {p.targetCountries.map((c) => countryName(c, locale)).join(", ")}</p>}
            </div>
          )}
          {u.role === "partner" && (
            <div className="card space-y-3 p-6">
              {p.partnerType && <p><span className="badge">{t.d("partner", p.partnerType)}</span></p>}
              {p.services && <div><h2 className="mb-1 text-base">{t("prof.services")}</h2><p className="prose-x">{p.services}</p></div>}
              {p.capabilities && <div><h2 className="mb-1 text-base">{t("prof.capabilities")}</h2><p className="prose-x">{p.capabilities}</p></div>}
            </div>
          )}
        </div>
      )}

      {items.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-5 text-2xl">{t("dir.inventions")}</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{items.map((i) => <InventionCard key={i.id} item={i} t={t} locale={locale} />)}</div>
        </section>
      )}
    </div>
  );
}
