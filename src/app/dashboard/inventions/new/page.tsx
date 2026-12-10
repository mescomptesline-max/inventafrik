import { ApiForm } from "@/components/ApiForm";
import { PageHeader } from "@/components/ui";
import { getDomains } from "@/lib/catalog";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { inventionFields } from "@/lib/inventionFields";

export const dynamic = "force-dynamic";

export default async function NewInvention() {
  await requireUser(["inventor"]);
  const { t, locale } = await getT();
  const domains = await getDomains(locale);
  return (
    <>
      <PageHeader title={t("dash.newInvention")} />
      <div className="card p-6">
        <ApiForm action="/api/inventions" columns={2} submitLabel={t("common.create")} successMessage={t("form.createdDraft")} redirectTo="/dashboard/inventions/{id}" fields={inventionFields(t, locale, domains)} />
      </div>
    </>
  );
}
