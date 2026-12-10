import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, payments } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { Alert, DataTable, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, fmtUsd, getActiveMembership, getSettings, paymentsConfigured } from "@/lib/services";
import { getProvider } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function MembershipPage() {
  const user = await requireUser(["inventor"]);
  const { t, locale } = await getT();
  const [active, settings, history, all] = await Promise.all([
    getActiveMembership(user.id), getSettings(),
    db.select().from(payments).where(eq(payments.userId, user.id)).orderBy(desc(payments.createdAt)).limit(50),
    db.select().from(memberships).where(eq(memberships.userId, user.id)).orderBy(desc(memberships.createdAt)).limit(1),
  ]);
  const last = active ?? all[0];
  const status = active ? "active" : last ? (last.status === "active" ? "expired" : last.status) : "none";
  const canPay = Boolean(getProvider()) && paymentsConfigured();
  return (
    <>
      <PageHeader title={t("mem.title")} subtitle={t("mem.fee")} />
      <div className="space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          <section className="card space-y-3 p-6">
            <p className="text-4xl font-extrabold text-brand">{fmtUsd(settings.membership_fee_usd, locale)} <span className="text-sm font-semibold text-muted">{t("mem.perYear")}</span></p>
            <p className="text-sm font-semibold text-leaf-700">{t("mem.investorFree")}</p>
            <p className="text-xs text-muted">{t("mem.partnerInfo")}</p>
            <p className="rounded-xl bg-ivory p-3 text-xs"><b className="text-brand">{t("mem.rule")} :</b> {settings.inventor_membership_required_to_publish ? t("mem.ruleRequired") : t("mem.ruleNotRequired")}</p>
          </section>
          <section className="card space-y-3 p-6">
            <h2 className="text-lg">{t("mem.current")}</h2>
            <StatusBadge status={status === "none" ? "draft" : status} label={t.d("mstatus", status)} />
            {last && (
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-muted">{t("mem.startsAt")}</dt><dd className="font-semibold">{fmtDate(last.startsAt, locale)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">{t("mem.expiresAt")}</dt><dd className="font-semibold">{fmtDate(last.expiresAt, locale)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">{t("mem.autoRenew")}</dt><dd className="font-semibold">{last.autoRenew ? t("common.yes") : t("common.no")}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">{t("common.type")}</dt><dd className="font-semibold">{t.d("mem.source", last.source)}</dd></div>
              </dl>
            )}
            {canPay ? <ActionButton url="/api/membership" label={t("mem.pay")} variant="accent" small={false} /> : <Alert tone="warn">{t("mem.notConfigured")}</Alert>}
            <p className="text-xs text-muted">{t("mem.autoRenewOff")}</p>
          </section>
        </div>
        <section>
          <h2 className="mb-3 text-lg">{t("mem.history")}</h2>
          <DataTable rows={history} empty={<EmptyState title={t("mem.noPayments")} />} columns={[
            { header: t("common.date"), cell: (p) => fmtDate(p.createdAt, locale, true) },
            { header: t("common.amount"), cell: (p) => fmtUsd(p.amountUsd, locale) },
            { header: t("common.status"), cell: (p) => <StatusBadge status={p.status} label={t.d("paystatus", p.status)} /> },
            { header: t("mem.reference"), cell: (p) => <code className="text-xs">{p.providerReference ?? "—"}</code> },
          ]} />
        </section>
      </div>
    </>
  );
}
