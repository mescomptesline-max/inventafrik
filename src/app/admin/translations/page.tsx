import { asc } from "drizzle-orm";
import { db } from "@/db";
import { translationOverrides } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { ApiForm } from "@/components/ApiForm";
import { Alert, DataTable, EmptyState, PageHeader } from "@/components/ui";
import { LOCALES } from "@/lib/constants";
import { requireUser } from "@/lib/auth";
import { dictionaries, getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function AdminTranslations() {
  await requireUser(["admin"]);
  const { t } = await getT();
  const rows = await db.select().from(translationOverrides).orderBy(asc(translationOverrides.locale), asc(translationOverrides.key));
  const keys = Object.keys(dictionaries.fr).sort();
  return (
    <>
      <PageHeader title={t("adm.translations")} subtitle={t("adm.tr.hint")} />
      <section className="card mb-8 p-6">
        <ApiForm action="/api/admin/translations" method="PUT" columns={2} submitLabel={t("common.save")} resetOnSuccess fields={[
          { name: "locale", label: t("adm.tr.locale"), type: "select", required: true, defaultValue: "fr", options: LOCALES.map((l) => ({ value: l, label: l.toUpperCase() })) },
          { name: "key", label: t("adm.tr.key"), required: true, hint: `${keys.length} keys — e.g. hero.title, nav.discover` },
          { name: "value", label: t("adm.tr.value"), type: "textarea", required: true, rows: 3, wide: true },
        ]} />
      </section>
      <h2 className="mb-3 text-lg">{t("adm.tr.overrides")}</h2>
      <DataTable rows={rows} empty={<EmptyState title={t("adm.tr.none")} />} columns={[
        { header: t("adm.tr.locale"), cell: (r) => <span className="badge">{r.locale.toUpperCase()}</span> },
        { header: t("adm.tr.key"), cell: (r) => <code className="text-xs">{r.key}</code> },
        { header: t("adm.tr.value"), cell: (r) => r.value },
        { header: t("adm.tr.current"), cell: (r) => <span className="text-xs text-muted">{(dictionaries[r.locale as "fr" | "en"] as Record<string, string>)[r.key]}</span> },
        { header: t("common.actions"), cell: (r) => <ActionButton url="/api/admin/translations" method="DELETE" body={{ locale: r.locale, key: r.key }} label={t("common.reset")} confirm={t("common.confirm") + " ?"} /> },
      ]} />
      <div className="mt-6"><Alert>{t("adm.tr.hint")}</Alert></div>
    </>
  );
}
