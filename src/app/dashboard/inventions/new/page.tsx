import { PageHeader } from "@/components/ui";
import { getDomains } from "@/lib/catalog";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { inventionFields } from "@/lib/inventionFields";
import { InventionWizard } from "@/components/InventionWizard";

export const dynamic = "force-dynamic";

export default async function NewInvention() {
  await requireUser(["inventor"]);
  const { t, locale } = await getT();
  const domains = await getDomains(locale);
  return (
    <>
      <PageHeader title={t("dash.newInvention")} />
      <InventionWizard fields={inventionFields(t, locale, domains)} locale={locale} />
    </>
  );
}
