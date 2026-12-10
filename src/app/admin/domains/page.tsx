import { ActionButton } from "@/components/ActionButton";
import { ApiForm } from "@/components/ApiForm";
import { DataTable, DomainIcon, PageHeader, StatusBadge } from "@/components/ui";
import { getDomains } from "@/lib/catalog";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/db";
import { domains } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function AdminDomains() {
  await requireUser(["admin"]);
  const { t, locale } = await getT();
  const list = await getDomains(locale, true);
  const full = await db.select({ id: domains.id, fr: domains.nameFr, en: domains.nameEn }).from(domains);
  const names = new Map(full.map((d) => [d.id, d]));
  return (
    <>
      <PageHeader title={t("adm.domains")} />
      <section className="card mb-8 p-6">
        <h2 className="mb-4 text-lg">{t("adm.domain.new")}</h2>
        <ApiForm action="/api/admin/domains" columns={2} submitLabel={t("common.create")} resetOnSuccess fields={[
          { name: "slug", label: t("adm.domain.slug"), required: true, maxLength: 50 },
          { name: "icon", label: t("adm.domain.icon"), defaultValue: "lightbulb", hint: "wheat, heart-pulse, zap, cpu, droplets, factory, recycle, graduation-cap, landmark, truck, hammer, flask, leaf, lightbulb" },
          { name: "nameFr", label: t("adm.domain.nameFr"), required: true, maxLength: 100 },
          { name: "nameEn", label: t("adm.domain.nameEn"), required: true, maxLength: 100 },
          { name: "active", label: t("adm.domain.active"), type: "checkbox", defaultValue: true },
        ]} />
      </section>
      <DataTable rows={list} empty={<p className="text-sm text-muted">{t("common.noResults")}</p>} columns={[
        { header: t("adm.domain.icon"), cell: (d) => <DomainIcon name={d.icon} /> },
        { header: t("adm.domain.slug"), cell: (d) => <code className="text-xs">{d.slug}</code> },
        { header: t("adm.domain.nameFr"), cell: (d) => names.get(d.id)?.fr },
        { header: t("adm.domain.nameEn"), cell: (d) => names.get(d.id)?.en },
        { header: t("common.status"), cell: (d) => <StatusBadge status={d.active ? "active" : "draft"} label={d.active ? t("common.yes") : t("common.no")} /> },
        { header: t("common.actions"), cell: (d) => <ActionButton url={`/api/admin/domains/${d.id}`} method="PATCH" body={{ active: !d.active }} label={t("adm.domain.toggle")} confirm={t("common.confirm") + " ?"} /> },
      ]} />
    </>
  );
}
