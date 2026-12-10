import Link from "next/link";
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { db } from "@/db";
import { inventions, users } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { DataTable, EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/ui";
import { INVENTION_STATUSES, countryName } from "@/lib/constants";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { escapeLike, fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function AdminInventions({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await requireUser(["admin"]);
  const sp = await searchParams;
  const { t, locale } = await getT();
  const conds = [];
  if (sp.status && (INVENTION_STATUSES as readonly string[]).includes(sp.status)) conds.push(eq(inventions.status, sp.status as (typeof INVENTION_STATUSES)[number]));
  if (sp.q) conds.push(ilike(inventions.title, `%${escapeLike(sp.q.slice(0, 80))}%`));
  const where = conds.length ? and(...conds) : undefined;
  const size = 20;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(inventions).where(where);
  const pages = Math.max(1, Math.ceil(n / size));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), pages);
  const rows = await db.select({ i: inventions, owner: users.name }).from(inventions).innerJoin(users, eq(users.id, inventions.ownerId)).where(where).orderBy(desc(inventions.updatedAt)).limit(size).offset((page - 1) * size);
  return (
    <>
      <PageHeader title={t("adm.inventions")} subtitle={`${n} ${t("common.results")}`} />
      <form method="get" className="mb-6 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} className="input max-w-xs" placeholder={t("common.search")} aria-label={t("common.search")} />
        <select name="status" defaultValue={sp.status ?? ""} className="input max-w-52" aria-label={t("common.status")}>
          <option value="">{t("common.status")}: {t("common.all")}</option>
          {INVENTION_STATUSES.map((s) => <option key={s} value={s}>{t.d("istatus", s)}</option>)}
        </select>
        <button className="btn-primary">{t("common.filter")}</button>
      </form>
      <DataTable rows={rows} empty={<EmptyState title={t("common.noResults")} />} columns={[
        { header: t("form.inventionTitle"), cell: ({ i }) => <Link href={`/inventions/${i.slug}`} className="font-bold text-brand hover:underline">{i.title}</Link> },
        { header: t("adm.owner"), cell: ({ owner }) => owner },
        { header: t("common.country"), cell: ({ i }) => countryName(i.country, locale) },
        { header: t("common.status"), cell: ({ i }) => <StatusBadge status={i.status} label={t.d("istatus", i.status)} /> },
        { header: t("dash.stats.views"), cell: ({ i }) => i.views },
        { header: t("common.updated"), cell: ({ i }) => fmtDate(i.updatedAt, locale) },
        { header: t("common.actions"), cell: ({ i }) => i.status === "published" ? <ActionButton url={`/api/admin/inventions/${i.id}`} method="PATCH" body={{ action: "unpublish" }} label={t("adm.unpublish")} variant="danger" confirm={t("adm.confirmReject")} /> : i.status === "pending" ? <Link href="/admin/moderation" className="btn-outline btn-sm">{t("adm.moderation")}</Link> : null },
      ]} />
      <Pagination page={page} pages={pages} path="/admin/inventions" params={{ q: sp.q, status: sp.status }} labels={{ prev: t("common.previous"), next: t("common.next"), page: t("common.page"), of: t("common.of") }} />
    </>
  );
}
