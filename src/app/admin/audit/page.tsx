import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { DataTable, EmptyState, PageHeader, Pagination } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { escapeLike, fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; page?: string }> }) {
  await requireUser(["admin"]);
  const sp = await searchParams;
  const { t, locale } = await getT();
  const where = sp.action ? and(ilike(auditLogs.action, `%${escapeLike(sp.action.slice(0, 60))}%`)) : undefined;
  const size = 30;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(auditLogs).where(where);
  const pages = Math.max(1, Math.ceil(n / size));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), pages);
  const rows = await db.select({ a: auditLogs, actor: users.name }).from(auditLogs).leftJoin(users, eq(users.id, auditLogs.actorId)).where(where).orderBy(desc(auditLogs.createdAt)).limit(size).offset((page - 1) * size);
  return (
    <>
      <PageHeader title={t("adm.audit")} subtitle={`${n} ${t("common.results")}`} />
      <form method="get" className="mb-6 flex gap-2">
        <input name="action" defaultValue={sp.action} className="input max-w-xs" placeholder="admin.user, auth.login…" aria-label={t("adm.audit.action")} />
        <button className="btn-primary">{t("common.filter")}</button>
      </form>
      <DataTable rows={rows} empty={<EmptyState title={t("adm.noActivity")} />} columns={[
        { header: t("common.date"), cell: ({ a }) => <span className="whitespace-nowrap">{fmtDate(a.createdAt, locale, true)}</span> },
        { header: t("adm.audit.actor"), cell: ({ actor }) => actor ?? "—" },
        { header: t("adm.audit.action"), cell: ({ a }) => <code className="rounded bg-ivory px-1.5 py-0.5 text-xs font-semibold text-brand">{a.action}</code> },
        { header: t("adm.audit.target"), cell: ({ a }) => <span className="text-xs text-muted">{a.targetType ?? ""} {a.targetId?.slice(0, 8) ?? ""}</span> },
        { header: t("adm.audit.ip"), cell: ({ a }) => <span className="text-xs text-muted">{a.ip ?? "—"}</span> },
      ]} />
      <Pagination page={page} pages={pages} path="/admin/audit" params={{ action: sp.action }} labels={{ prev: t("common.previous"), next: t("common.next"), page: t("common.page"), of: t("common.of") }} />
    </>
  );
}
