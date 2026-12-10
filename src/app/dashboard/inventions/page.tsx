import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { inventions } from "@/db/schema";
import { DataTable, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { countryName } from "@/lib/constants";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function MyInventions() {
  const user = await requireUser(["inventor"]);
  const { t, locale } = await getT();
  const rows = await db.select().from(inventions).where(eq(inventions.ownerId, user.id)).orderBy(desc(inventions.updatedAt));
  return (
    <>
      <PageHeader title={t("dash.inventions")} actions={<Link href="/dashboard/inventions/new" className="btn-accent btn-sm">{t("dash.newInvention")}</Link>} />
      <DataTable rows={rows} empty={<EmptyState title={t("dash.noInventions")} text={t("dash.noInventionsHint")} action={<Link href="/dashboard/inventions/new" className="btn-accent btn-sm">{t("dash.newInvention")}</Link>} />} columns={[
        { header: t("form.inventionTitle"), cell: (r) => <Link href={`/dashboard/inventions/${r.id}`} className="font-bold text-brand hover:underline">{r.title}</Link> },
        { header: t("common.status"), cell: (r) => <StatusBadge status={r.status} label={t.d("istatus", r.status)} /> },
        { header: t("common.country"), cell: (r) => countryName(r.country, locale) },
        { header: t("common.stage"), cell: (r) => t.d("stage", r.stage) },
        { header: t("dash.stats.views"), cell: (r) => r.views },
        { header: t("common.updated"), cell: (r) => fmtDate(r.updatedAt, locale) },
      ]} />
    </>
  );
}
