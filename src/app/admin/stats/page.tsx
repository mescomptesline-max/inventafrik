import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { EmptyState, PageHeader } from "@/components/ui";
import { countryName } from "@/lib/constants";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

type Row = { label: string; n: number };

function Bars({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="card p-6">
      <h2 className="mb-4 text-base">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-muted">{empty}</p> : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.label} className="text-sm">
              <div className="mb-1 flex justify-between gap-3"><span className="truncate font-semibold text-brand">{r.label}</span><span className="tabular-nums text-muted">{r.n}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-ivory"><div className="h-full rounded-full bg-leaf" style={{ width: `${(r.n / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function AdminStats() {
  await requireUser(["admin"]);
  const { t, locale } = await getT();
  const q = <T extends Record<string, unknown>>(s: ReturnType<typeof sql>) => db.execute<T>(s).then((r) => r.rows);
  const [byCountry, byDomain, byStage, signups, top] = await Promise.all([
    q<{ k: string; n: number }>(sql`select country k, count(*)::int n from inventions where status = 'published' group by 1 order by 2 desc limit 10`),
    q<{ k: string | null; n: number }>(sql`select d.${sql.raw(locale === "fr" ? "name_fr" : "name_en")} k, count(*)::int n from inventions i left join domains d on d.id = i.domain_id where i.status = 'published' group by 1 order by 2 desc limit 10`),
    q<{ k: string; n: number }>(sql`select stage k, count(*)::int n from inventions where status = 'published' group by 1 order by 2 desc`),
    q<{ k: string; n: number }>(sql`select to_char(date_trunc('month', created_at), 'YYYY-MM') k, count(*)::int n from users where created_at > now() - interval '6 months' group by 1 order by 1`),
    q<{ title: string; slug: string; views: number }>(sql`select title, slug, views from inventions where status = 'published' order by views desc limit 8`),
  ]);
  const e = t("common.noResults");
  return (
    <>
      <PageHeader title={t("adm.stats")} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Bars title={t("adm.stats.byCountry")} rows={byCountry.map((r) => ({ label: countryName(r.k, locale), n: r.n }))} empty={e} />
        <Bars title={t("adm.stats.byDomain")} rows={byDomain.map((r) => ({ label: r.k ?? "—", n: r.n }))} empty={e} />
        <Bars title={t("adm.stats.byStage")} rows={byStage.map((r) => ({ label: t.d("stage", r.k), n: r.n }))} empty={e} />
        <Bars title={t("adm.stats.signups")} rows={signups.map((r) => ({ label: r.k, n: r.n }))} empty={e} />
      </div>
      <section className="card mt-6 p-6">
        <h2 className="mb-4 text-base">{t("adm.stats.topViewed")}</h2>
        {top.length === 0 ? <EmptyState title={e} /> : (
          <ol className="space-y-2 text-sm">
            {top.map((r) => <li key={r.slug} className="flex justify-between gap-3"><Link href={`/inventions/${r.slug}`} className="truncate font-semibold text-brand hover:underline">{r.title}</Link><span className="tabular-nums text-muted">{r.views}</span></li>)}
          </ol>
        )}
      </section>
    </>
  );
}
