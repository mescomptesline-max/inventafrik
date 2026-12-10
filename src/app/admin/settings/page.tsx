import { ApiForm } from "@/components/ApiForm";
import { Alert, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { getSettings } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function AdminSettings() {
  await requireUser(["admin"]);
  const { t } = await getT();
  const s = await getSettings();
  return (
    <>
      <PageHeader title={t("adm.settings")} subtitle={t("adm.settings.hint")} />
      <div className="space-y-6">
        <section className="card p-6">
          <ApiForm action="/api/admin/settings" method="PUT" columns={2} submitLabel={t("adm.settings.save")} fields={[
            { name: "membership_fee_usd", label: t("adm.settings.fee"), type: "number", required: true, defaultValue: s.membership_fee_usd },
            { name: "membership_expiry_warning_days", label: t("adm.settings.warnDays"), type: "number", required: true, defaultValue: s.membership_expiry_warning_days },
            { name: "contact_email", label: t("adm.settings.contactEmail"), type: "email", defaultValue: s.contact_email, wide: true },
            { name: "inventor_membership_required_to_publish", label: t("adm.settings.requireMembership"), type: "checkbox", defaultValue: s.inventor_membership_required_to_publish, wide: true },
            { name: "partner_requires_approval", label: t("adm.settings.partnerApproval"), type: "checkbox", defaultValue: s.partner_requires_approval, wide: true },
            { name: "moderate_edits", label: t("adm.settings.moderateEdits"), type: "checkbox", defaultValue: s.moderate_edits, wide: true },
          ]} />
        </section>
        <section className="card space-y-2 p-6">
          <h2 className="text-lg">{t("adm.settings.payment")}</h2>
          <Alert tone="warn">{process.env.PAYMENT_PROVIDER ? `${process.env.PAYMENT_PROVIDER}` : t("adm.settings.paymentNone")}</Alert>
          <p className="text-xs text-muted">{t("mem.notConfigured")}</p>
        </section>
      </div>
    </>
  );
}
