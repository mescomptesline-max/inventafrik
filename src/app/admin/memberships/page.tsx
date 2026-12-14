import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { memberships, payments, users } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { ApiForm } from "@/components/ApiForm";
import { DataTable, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, fmtUsd } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function AdminMemberships() {
  await requireUser(["admin"]);
  const { t, locale } = await getT();
  const [rows, pays, inventors] = await Promise.all([
    db.select({ m: memberships, name: users.name, email: users.email, expired: sql<boolean>`(${memberships.expiresAt} is not null and ${memberships.expiresAt} <= now())` }).from(memberships).innerJoin(users, eq(users.id, memberships.userId)).orderBy(desc(memberships.createdAt)).limit(100),
    db.select({ p: payments, name: users.name }).from(payments).innerJoin(users, eq(users.id, payments.userId)).orderBy(desc(payments.createdAt)).limit(50),
    db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.role, "inventor")).orderBy(users.name).limit(300),
  ]);
  // Expiry is evaluated by the database (now()) in the query above: no impure clock read during render.
  const effective = (m: (typeof rows)[number]["m"], expired: boolean) => (m.status === "active" && expired ? "expired" : m.status);
  return (
    <>
      <PageHeader title={t("adm.memberships")} />
      <section className="card mb-8 p-6">
        <h2 className="mb-4 text-lg">{t("adm.grant")}</h2>
        <ApiForm action="/api/admin/memberships" extra={{ action: "grant" }} columns={2} submitLabel={t("adm.grant")} resetOnSuccess fields={[
          { name: "userId", label: t("role.inventor"), type: "select", required: true, options: inventors.map((u) => ({ value: u.id, label: `${u.name} — ${u.email}` })) },
          { name: "days", label: t("adm.grantDays"), type: "number", defaultValue: 365, required: true },
        ]} />
      </section>
      <DataTable rows={rows} empty={<EmptyState title={t("common.noResults")} />} columns={[
        { header: t("common.name"), cell: ({ name, email }) => <div><p className="font-bold text-brand">{name}</p><p className="text-xs text-muted">{email}</p></div> },
        { header: t("common.status"), cell: ({ m, expired }) => <StatusBadge status={effective(m, expired)} label={t.d("mstatus", effective(m, expired))} /> },
        { header: t("common.type"), cell: ({ m }) => t.d("mem.source", m.source) },
        { header: t("mem.startsAt"), cell: ({ m }) => fmtDate(m.startsAt, locale) },
        { header: t("mem.expiresAt"), cell: ({ m }) => fmtDate(m.expiresAt, locale) },
        { header: t("common.actions"), cell: ({ m, expired }) => effective(m, expired) === "active" ? <ActionButton url="/api/admin/memberships" body={{ userId: m.userId, action: "revoke" }} label={t("adm.revoke")} variant="danger" confirm={t("adm.confirmRevoke")} /> : null },
      ]} />
      <h2 className="mb-3 mt-10 text-lg">{t("mem.history")}</h2>
      <DataTable rows={pays} empty={<EmptyState title={t("mem.noPayments")} />} columns={[
        { header: t("common.date"), cell: ({ p }) => fmtDate(p.createdAt, locale, true) },
        { header: t("common.name"), cell: ({ name }) => name },
        { header: t("common.amount"), cell: ({ p }) => fmtUsd(p.amountUsd, locale) },
        { header: t("common.status"), cell: ({ p }) => <StatusBadge status={p.status} label={t.d("paystatus", p.status)} /> },
        { header: t("mem.reference"), cell: ({ p }) => <code className="text-xs">{p.provider}:{p.providerReference ?? "—"}</code> },
      ]} />
    </>
  );
}
