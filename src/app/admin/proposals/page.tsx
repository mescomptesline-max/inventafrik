import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { interests, inventions, proposals, users } from "@/db/schema";
import { DataTable, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, fmtUsd } from "@/lib/services";

export const dynamic = "force-dynamic";

// Supervision only: metadata is shown, the confidential description / extra / messages are intentionally NOT loaded.
export default async function AdminProposals() {
  await requireUser(["admin"]);
  const { t, locale } = await getT();
  const from = alias(users, "from_user");
  const to = alias(users, "to_user");
  const [rows, ints, [{ n }]] = await Promise.all([
    db.select({ p: { id: proposals.id, type: proposals.type, subject: proposals.subject, amountUsd: proposals.amountUsd, status: proposals.status, createdAt: proposals.createdAt }, title: inventions.title, slug: inventions.slug, fromName: from.name, toName: to.name })
      .from(proposals).innerJoin(inventions, eq(inventions.id, proposals.inventionId)).innerJoin(from, eq(from.id, proposals.fromUserId)).innerJoin(to, eq(to.id, proposals.toUserId)).orderBy(desc(proposals.createdAt)).limit(100),
    db.select({ id: interests.id, title: inventions.title, slug: inventions.slug, fromName: users.name, createdAt: interests.createdAt })
      .from(interests).innerJoin(inventions, eq(inventions.id, interests.inventionId)).innerJoin(users, eq(users.id, interests.fromUserId)).orderBy(desc(interests.createdAt)).limit(50),
    db.select({ n: sql<number>`count(*)::int` }).from(interests),
  ]);
  return (
    <>
      <PageHeader title={t("adm.proposals")} />
      <DataTable rows={rows} empty={<EmptyState title={t("dash.noProposals")} />} columns={[
        { header: t("common.date"), cell: ({ p }) => fmtDate(p.createdAt, locale) },
        { header: t("int.invention"), cell: ({ title, slug }) => <Link href={`/inventions/${slug}`} className="font-bold text-brand hover:underline">{title}</Link> },
        { header: t("common.from"), cell: ({ fromName }) => fromName },
        { header: t("common.to"), cell: ({ toName }) => toName },
        { header: t("common.type"), cell: ({ p }) => t.d("ptype", p.type) },
        { header: t("common.amount"), cell: ({ p }) => p.amountUsd ? fmtUsd(p.amountUsd, locale) : "—" },
        { header: t("common.status"), cell: ({ p }) => <StatusBadge status={p.status} label={t.d("pstatus", p.status)} /> },
      ]} />
      <h2 className="mb-3 mt-10 text-lg">{t("adm.kpi.interests")} ({n})</h2>
      <DataTable rows={ints} empty={<EmptyState title={t("dash.noInterests")} />} columns={[
        { header: t("common.date"), cell: (i) => fmtDate(i.createdAt, locale) },
        { header: t("int.invention"), cell: (i) => <Link href={`/inventions/${i.slug}`} className="font-bold text-brand hover:underline">{i.title}</Link> },
        { header: t("int.from"), cell: (i) => i.fromName },
      ]} />
    </>
  );
}
