import { desc, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { Briefcase, Building2, CheckCircle2, CreditCard, Gavel, Handshake, Hourglass, Lightbulb, ScrollText, Users, XCircle, Rocket } from "lucide-react";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { EmptyState, PageHeader, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  await requireUser(["admin"]);
  const { t, locale } = await getT();
  const [[k], recent] = await Promise.all([
    db.execute<Record<string, number>>(sql`select
      (select count(*)::int from users) users,
      (select count(*)::int from users where role = 'inventor') inventors,
      (select count(*)::int from users where role = 'investor') investors,
      (select count(*)::int from users where role = 'partner') partners,
      (select count(*)::int from inventions) inventions,
      (select count(*)::int from inventions where status = 'pending') pending,
      (select count(*)::int from inventions where status = 'published') published,
      (select count(*)::int from inventions where status = 'rejected') rejected,
      (select count(*)::int from memberships where status = 'active' and expires_at > now()) active_m,
      (select count(*)::int from memberships where status = 'expired' or (status = 'active' and expires_at <= now())) expired_m,
      (select count(*)::int from proposals where status in ('submitted','in_review')) open_p,
      (select count(*)::int from interests) interests`).then((r) => r.rows),
    db.select({ a: auditLogs, actor: users.name }).from(auditLogs).leftJoin(users, eq(users.id, auditLogs.actorId)).orderBy(desc(auditLogs.createdAt)).limit(15),
  ]);
  return (
    <>
      <PageHeader title={t("adm.dashboard")} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("adm.kpi.users")} value={k.users} icon={<Users className="size-6" />} />
        <StatCard label={t("adm.kpi.inventors")} value={k.inventors} icon={<Rocket className="size-6" />} tone="leaf" />
        <StatCard label={t("adm.kpi.investors")} value={k.investors} icon={<Briefcase className="size-6" />} />
        <StatCard label={t("adm.kpi.partners")} value={k.partners} icon={<Building2 className="size-6" />} tone="leaf" />
        <StatCard label={t("adm.kpi.inventions")} value={k.inventions} icon={<Lightbulb className="size-6" />} />
        <StatCard label={t("adm.kpi.pending")} value={k.pending} icon={<Hourglass className="size-6" />} tone="gold" />
        <StatCard label={t("adm.kpi.published")} value={k.published} icon={<CheckCircle2 className="size-6" />} tone="leaf" />
        <StatCard label={t("adm.kpi.rejected")} value={k.rejected} icon={<XCircle className="size-6" />} />
        <StatCard label={t("adm.kpi.activeMemberships")} value={k.active_m} icon={<CreditCard className="size-6" />} tone="leaf" />
        <StatCard label={t("adm.kpi.expiredMemberships")} value={k.expired_m} icon={<CreditCard className="size-6" />} tone="gold" />
        <StatCard label={t("adm.kpi.openProposals")} value={k.open_p} icon={<ScrollText className="size-6" />} />
        <StatCard label={t("adm.kpi.interests")} value={k.interests} icon={<Handshake className="size-6" />} tone="leaf" />
      </div>
      <h2 className="mb-3 mt-10 flex items-center gap-2 text-xl"><Gavel className="size-5" aria-hidden />{t("adm.recent")}</h2>
      {recent.length ? (
        <ul className="card divide-y divide-line overflow-hidden text-sm">
          {recent.map(({ a, actor }) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <span><code className="rounded bg-ivory px-1.5 py-0.5 text-xs font-semibold text-brand">{a.action}</code> <span className="text-muted">{actor ?? "—"}</span></span>
              <time className="text-xs text-muted">{fmtDate(a.createdAt, locale, true)}</time>
            </li>
          ))}
        </ul>
      ) : <EmptyState title={t("adm.noActivity")} />}
    </>
  );
}
