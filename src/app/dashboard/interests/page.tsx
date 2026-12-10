import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { interests, inventions, users } from "@/db/schema";
import { ApiForm } from "@/components/ApiForm";
import { DataTable, EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function InterestsPage() {
  const user = await requireUser(["inventor", "investor", "partner"]);
  const { t, locale } = await getT();
  const received = user.role === "inventor";
  const rows = await db.select({ i: interests, title: inventions.title, slug: inventions.slug, fromName: users.name, fromId: users.id, fromRole: users.role })
    .from(interests).innerJoin(inventions, eq(inventions.id, interests.inventionId)).innerJoin(users, eq(users.id, interests.fromUserId))
    .where(received ? eq(inventions.ownerId, user.id) : eq(interests.fromUserId, user.id)).orderBy(desc(interests.createdAt)).limit(200);
  return (
    <>
      <PageHeader title={t("int.title")} subtitle={received ? t("dash.received") : t("dash.sent")} />
      <DataTable rows={rows} empty={<EmptyState title={t("dash.noInterests")} />} columns={[
        { header: t("int.invention"), cell: (r) => <Link href={`/inventions/${r.slug}`} className="font-bold text-brand hover:underline">{r.title}</Link> },
        ...(received ? [{ header: t("int.from"), cell: (r: (typeof rows)[number]) => <span><Link href={`/members/${r.fromId}`} className="font-semibold text-brand hover:underline">{r.fromName}</Link> <span className="badge ml-1">{t.d("role", r.fromRole)}</span></span> }] : []),
        { header: t("common.message"), cell: (r) => <span className="whitespace-pre-line text-ink/80">{r.i.message ?? "—"}</span> },
        { header: t("common.date"), cell: (r) => fmtDate(r.i.createdAt, locale) },
        ...(received ? [{ header: t("common.actions"), cell: (r: (typeof rows)[number]) => (
          <details className="w-64">
            <summary className="btn-outline btn-sm cursor-pointer">{t("inv.contact")}</summary>
            <div className="mt-3"><ApiForm action="/api/conversations" extra={{ userId: r.fromId }} submitLabel={t("common.send")} redirectTo="/dashboard/messages/{id}" fields={[{ name: "body", label: t("common.message"), type: "textarea", required: true, rows: 3 }]} /></div>
          </details>
        ) }] : []),
      ]} />
    </>
  );
}
