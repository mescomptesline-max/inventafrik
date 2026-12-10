import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileCheck2, Handshake, Lock, MessagesSquare, Rocket, ShieldCheck, TrendingUp, UserPlus, Users, Globe2, Briefcase, Building2, Search, BadgeCheck } from "lucide-react";
import { DomainIcon, EmptyState, StatCard } from "@/components/ui";
import { InventionCard } from "@/components/InventionCard";
import { getDomains, publicStats, recentInventions } from "@/lib/catalog";
import { listPublishedContents } from "@/lib/content";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { t, locale } = await getT();
  const [stats, recent, domains, news] = await Promise.all([publicStats(), recentInventions(locale, 6), getDomains(locale), listPublishedContents(locale, 3)]);
  const iconOf = new Map(domains.map((d) => [d.slug, d.icon]));
  const why = [
    { i: Globe2, k: "1" }, { i: Handshake, k: "2" }, { i: Lock, k: "3" }, { i: ShieldCheck, k: "4" },
  ] as const;
  const how = [{ i: UserPlus, k: "1" }, { i: FileCheck2, k: "2" }, { i: ShieldCheck, k: "3" }, { i: MessagesSquare, k: "4" }] as const;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-white">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_85%_20%,var(--color-brand-50),transparent_55%)]" />
        <div className="container-x relative grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="animate-fade-up">
            <p className="eyebrow mb-4">{t("hero.eyebrow")}</p>
            <h1 className="text-[clamp(2.1rem,5vw,3.6rem)] font-extrabold leading-[1.08]">{t("hero.title")}</h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-ink/75 sm:text-lg">{t("hero.subtitle")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/inventions" className="btn-primary">{t("hero.cta1")}<ArrowRight className="size-4" aria-hidden /></Link>
              <Link href="/register" className="btn-accent">{t("hero.cta2")}</Link>
            </div>
            <p className="mt-6 max-w-xl border-l-2 border-gold pl-3 text-xs leading-5 text-muted">{t("home.protection")}</p>
          </div>
          <div className="relative mx-auto w-full max-w-xl animate-float">
            <Image src="/images/hero-globe.png" alt="" width={1248} height={832} priority sizes="(min-width:1024px) 560px, 90vw" className="h-auto w-full mix-blend-multiply" />
          </div>
        </div>
      </section>

      {/* Mission */}
      <section className="section-y">
        <div className="container-x grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="eyebrow mb-3">InventAfrik</p>
            <h2 className="text-3xl sm:text-4xl">{t("home.mission.title")}</h2>
            <p className="mt-4 text-base leading-7 text-ink/80">{t("home.mission.text")}</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {(["p1", "p2", "p3", "p4", "p5"] as const).map((k) => (
              <li key={k} className="card flex items-start gap-3 p-4 text-sm font-semibold text-brand">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-leaf" aria-hidden />{t(`home.mission.${k}`)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Recent inventions */}
      <section className="bg-white section-y">
        <div className="container-x">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-3xl">{t("home.recent.title")}</h2>
            <Link href="/inventions" className="btn-outline btn-sm">{t("common.seeAll")}<ArrowRight className="size-4" aria-hidden /></Link>
          </div>
          {recent.length ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {recent.map((it) => <InventionCard key={it.id} item={it} t={t} locale={locale} domainIcon={iconOf.get(it.domainSlug ?? "")} />)}
            </div>
          ) : <EmptyState title={t("home.recent.empty")} />}
        </div>
      </section>

      {/* Domains */}
      {domains.length > 0 && (
        <section className="section-y">
          <div className="container-x">
            <p className="eyebrow mb-3">{t("common.domain")}</p>
            <h2 className="text-3xl">{t("home.domains.title")}</h2>
            <p className="mt-2 text-sm text-muted">{t("home.domains.subtitle")}</p>
            <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {domains.map((d) => (
                <Link key={d.id} href={`/inventions?domain=${d.slug}`} className="card card-hover group flex flex-col gap-3 p-5">
                  <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand transition group-hover:bg-brand group-hover:text-white"><DomainIcon name={d.icon} /></span>
                  <span className="text-sm font-bold text-brand">{d.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Why join */}
      <section className="bg-brand section-y text-white">
        <div className="container-x">
          <h2 className="max-w-2xl text-3xl !text-white">{t("home.why.title")}</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {why.map(({ i: Icon, k }) => (
              <div key={k} className="rounded-2xl border border-white/15 bg-white/5 p-6">
                <span className="mb-4 grid size-11 place-items-center rounded-xl bg-white/10 text-gold"><Icon className="size-5" aria-hidden /></span>
                <h3 className="text-base !text-white">{t(`home.why.${k}.t`)}</h3>
                <p className="mt-2 text-sm leading-6 text-white/75">{t(`home.why.${k}.d`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Three spaces */}
      <section className="section-y">
        <div className="container-x grid gap-6 lg:grid-cols-3">
          {([
            ["inventor", Rocket, "/register?role=inventor", t("dir.joinInventor")],
            ["investor", TrendingUp, "/register?role=investor", t("dir.joinInvestor")],
            ["partner", Building2, "/register?role=partner", t("dir.joinPartner")],
          ] as const).map(([k, Icon, href, cta]) => (
            <div key={k} className="card flex flex-col p-8">
              <span className="mb-5 grid size-12 place-items-center rounded-xl bg-leaf-50 text-leaf-700"><Icon className="size-6" aria-hidden /></span>
              <h3 className="text-xl">{t(`home.spaces.${k}.t`)}</h3>
              <p className="mt-3 flex-1 text-sm leading-6 text-ink/75">{t(`home.spaces.${k}.d`)}</p>
              <Link href={href} className="btn-outline mt-6 self-start">{cta}<ArrowRight className="size-4" aria-hidden /></Link>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="bg-white section-y">
        <div className="container-x">
          <h2 className="text-3xl">{t("home.how.title")}</h2>
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {how.map(({ i: Icon, k }, idx) => (
              <li key={k} className="relative rounded-2xl bg-ivory p-6">
                <span className="absolute right-5 top-4 text-4xl font-extrabold text-brand/10">{idx + 1}</span>
                <span className="mb-4 grid size-11 place-items-center rounded-xl bg-white text-brand shadow-sm"><Icon className="size-5" aria-hidden /></span>
                <h3 className="text-base">{t(`home.how.${k}.t`)}</h3>
                <p className="mt-2 text-sm leading-6 text-ink/75">{t(`home.how.${k}.d`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Key figures — real data only */}
      <section className="section-y">
        <div className="container-x">
          <h2 className="text-3xl">{t("home.stats.title")}</h2>
          <p className="mt-2 text-sm text-muted">{t("home.stats.note")}</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label={t("home.stats.inventions")} value={stats.inventions} icon={<BadgeCheck className="size-6" />} />
            <StatCard label={t("home.stats.inventors")} value={stats.inventors} icon={<Users className="size-6" />} tone="leaf" />
            <StatCard label={t("home.stats.investors")} value={stats.investors} icon={<Briefcase className="size-6" />} />
            <StatCard label={t("home.stats.partners")} value={stats.partners} icon={<Building2 className="size-6" />} tone="leaf" />
            <StatCard label={t("home.stats.countries")} value={stats.countries} icon={<Globe2 className="size-6" />} tone="gold" />
          </div>
        </div>
      </section>

      {/* News */}
      {news.length > 0 && (
        <section className="bg-white section-y">
          <div className="container-x">
            <h2 className="text-3xl">{t("home.news.title")}</h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {news.map((n) => (
                <Link key={n.id} href={`/news/${n.slug}`} className="card card-hover p-6">
                  <span className="badge-green">{t.d("ckind", n.kind)}</span>
                  <h3 className="mt-3 text-lg">{n.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm text-ink/75">{n.body}</p>
                  <p className="mt-4 text-xs text-muted">{fmtDate(n.publishedAt, locale)}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="section-y">
        <div className="container-x">
          <div className="rounded-3xl bg-brand px-6 py-14 text-center text-white sm:px-14">
            <Search className="mx-auto mb-4 size-8 text-gold" aria-hidden />
            <h2 className="mx-auto max-w-2xl text-3xl !text-white">{t("home.cta.title")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-white/80">{t("home.cta.text")}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/register" className="btn bg-white text-brand hover:bg-ivory">{t("nav.join")}</Link>
              <Link href="/inventions" className="btn border border-white/40 text-white hover:bg-white/10">{t("hero.cta1")}</Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
