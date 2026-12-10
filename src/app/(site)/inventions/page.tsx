import type { Metadata } from "next";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { EmptyState, PageHeader, Pagination } from "@/components/ui";
import { InventionCard } from "@/components/InventionCard";
import { getDomains, searchLocalized } from "@/lib/catalog";
import { AFRICA_REGIONS, NEEDS, STAGES, countryOptions } from "@/lib/constants";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";
type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("catalog.title") };
}

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { t, locale } = await getT();
  const f = {
    q: one(sp.q)?.slice(0, 100), country: one(sp.country), region: one(sp.region), domain: one(sp.domain), stage: one(sp.stage),
    need: one(sp.need), since: one(sp.since), partnership: one(sp.partnership) === "1", financing: one(sp.financing) === "1",
    license: one(sp.license) === "1", sort: one(sp.sort) as "date" | "relevance" | "popularity" | undefined, page: Number(one(sp.page) ?? 1),
  };
  const [res, domains] = await Promise.all([searchLocalized(f, locale, 12), getDomains(locale)]);
  const iconOf = new Map(domains.map((d) => [d.slug, d.icon]));
  const countries = countryOptions(locale, true);
  const active = Object.entries({ ...f, page: undefined }).some(([, v]) => v);
  const params: Record<string, string | undefined> = {
    q: f.q, country: f.country, region: f.region, domain: f.domain, stage: f.stage, need: f.need, since: f.since, sort: f.sort,
    partnership: f.partnership ? "1" : undefined, financing: f.financing ? "1" : undefined, license: f.license ? "1" : undefined,
  };
  const sel = (name: string, label: string, value: string | undefined, opts: { value: string; label: string }[]) => (
    <div>
      <label htmlFor={`c-${name}`} className="label">{label}</label>
      <select id={`c-${name}`} name={name} defaultValue={value ?? ""} className="input">
        <option value="">{t("common.all")}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
  const check = (name: string, label: string, on: boolean) => (
    <label className="flex items-center gap-2.5 text-sm font-medium text-brand"><input type="checkbox" name={name} value="1" defaultChecked={on} className="size-4 accent-brand" />{label}</label>
  );

  const filters = (
    <form method="get" className="space-y-4">
      <div>
        <label htmlFor="c-q" className="label">{t("catalog.keyword")}</label>
        <input id="c-q" name="q" defaultValue={f.q} maxLength={100} className="input" placeholder={t("common.search")} />
      </div>
      {sel("country", t("common.country"), f.country, countries)}
      {sel("region", t("common.region"), f.region, AFRICA_REGIONS.map((r) => ({ value: r, label: t.d("region", r) })))}
      {sel("domain", t("common.domain"), f.domain, domains.map((d) => ({ value: d.slug, label: d.name })))}
      {sel("stage", t("common.stage"), f.stage, STAGES.map((s) => ({ value: s, label: t.d("stage", s) })))}
      {sel("need", t("catalog.needType"), f.need, NEEDS.map((n) => ({ value: n, label: t.d("need", n) })))}
      {sel("since", t("catalog.pubDate"), f.since, [{ value: "7", label: t("catalog.d7") }, { value: "30", label: t("catalog.d30") }, { value: "365", label: t("catalog.d365") }])}
      <div className="space-y-2.5 rounded-xl bg-ivory p-3">
        {check("partnership", t("catalog.openPartnership"), f.partnership)}
        {check("financing", t("catalog.needFinancing"), f.financing)}
        {check("license", t("catalog.openLicense"), f.license)}
      </div>
      {sel("sort", t("catalog.sort"), f.sort, [{ value: "date", label: t("catalog.sort.date") }, { value: "relevance", label: t("catalog.sort.relevance") }, { value: "popularity", label: t("catalog.sort.popularity") }])}
      <div className="flex gap-2">
        <button className="btn-primary flex-1">{t("common.apply")}</button>
        {active && <Link href="/inventions" className="btn-outline">{t("common.reset")}</Link>}
      </div>
    </form>
  );

  return (
    <div className="container-x py-10 sm:py-14">
      <PageHeader title={t("catalog.title")} subtitle={t("catalog.subtitle")} />
      <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
        <aside>
          <details className="card p-4 lg:hidden" open={active}>
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold text-brand"><SlidersHorizontal className="size-4" aria-hidden />{t("common.filter")}</summary>
            <div className="mt-4">{filters}</div>
          </details>
          <div className="card sticky top-24 hidden p-5 lg:block">{filters}</div>
        </aside>
        <section aria-live="polite">
          <p className="mb-4 text-sm font-semibold text-muted">{res.total} {t("common.results")}</p>
          {res.items.length ? (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {res.items.map((it) => <InventionCard key={it.id} item={it} t={t} locale={locale} domainIcon={iconOf.get(it.domainSlug ?? "")} />)}
            </div>
          ) : (
            <EmptyState title={t("catalog.empty")} text={t("catalog.emptyHint")} action={active ? <Link href="/inventions" className="btn-outline btn-sm">{t("common.reset")}</Link> : undefined} />
          )}
          <Pagination page={res.page} pages={res.pages} path="/inventions" params={params} labels={{ prev: t("common.previous"), next: t("common.next"), page: t("common.page"), of: t("common.of") }} />
        </section>
      </div>
    </div>
  );
}
