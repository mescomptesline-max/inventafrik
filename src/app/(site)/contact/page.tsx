import { ApiForm } from "@/components/ApiForm";
import { PageHeader } from "@/components/ui";
import { getT } from "@/lib/i18n";
import { getSettings } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function ContactPage() {
  const { t } = await getT();
  const s = await getSettings();
  return (
    <div className="container-x max-w-2xl py-12 sm:py-16">
      <PageHeader title={t("contact.title")} subtitle={t("contact.subtitle")} />
      {s.contact_email && <p className="mb-6 text-sm font-semibold text-brand">{s.contact_email}</p>}
      <div className="card p-6 sm:p-8">
        <ApiForm action="/api/contact" submitLabel={t("contact.send")} successMessage={t("contact.sent")} resetOnSuccess fields={[
          { name: "name", label: t("common.name"), required: true, maxLength: 120, autoComplete: "name" },
          { name: "email", label: t("common.email"), type: "email", required: true, autoComplete: "email" },
          { name: "subject", label: t("common.subject"), required: true, maxLength: 160 },
          { name: "body", label: t("common.message"), type: "textarea", required: true, rows: 6, maxLength: 5000 },
        ]} />
      </div>
    </div>
  );
}
