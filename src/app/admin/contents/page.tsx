import { desc } from "drizzle-orm";
import { db } from "@/db";
import { contents } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { ApiForm } from "@/components/ApiForm";
import { Alert, DataTable, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { CONTENT_KINDS } from "@/lib/constants";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function AdminContents() {
  await requireUser(["admin"]);
  const { t, locale } = await getT();
  const rows = await db.select().from(contents).orderBy(desc(contents.createdAt)).limit(100);
  return (
    <>
      <PageHeader title={t("adm.contents")} />
      <div className="mb-6"><Alert>{t("adm.content.hint")}</Alert></div>
      <section className="card mb-8 p-6">
        <h2 className="mb-4 text-lg">{t("adm.content.new")}</h2>
        <ApiForm action="/api/admin/contents" columns={2} submitLabel={t("common.create")} resetOnSuccess fields={[
          { name: "kind", label: t("adm.content.kind"), type: "select", required: true, defaultValue: "news", options: CONTENT_KINDS.map((k) => ({ value: k, label: t.d("ckind", k) })) },
          { name: "slug", label: t("adm.content.slug"), required: true, maxLength: 80 },
          { name: "titleFr", label: t("adm.content.titleFr"), required: true },
          { name: "titleEn", label: t("adm.content.titleEn"), required: true },
          { name: "bodyFr", label: t("adm.content.bodyFr"), type: "textarea", rows: 6, wide: true },
          { name: "bodyEn", label: t("adm.content.bodyEn"), type: "textarea", rows: 6, wide: true },
          { name: "published", label: t("adm.content.published"), type: "checkbox", wide: true },
        ]} />
      </section>
      <DataTable rows={rows} empty={<EmptyState title={t("common.noResults")} />} columns={[
        { header: t("adm.content.kind"), cell: (c) => <span className="badge">{t.d("ckind", c.kind)}</span> },
        { header: t("adm.content.slug"), cell: (c) => <code className="text-xs">{c.slug}</code> },
        { header: t("common.name"), cell: (c) => locale === "fr" ? c.titleFr : c.titleEn },
        { header: t("common.status"), cell: (c) => <StatusBadge status={c.published ? "published" : "draft"} label={c.published ? t("adm.content.published") : t("istatus.draft")} /> },
        { header: t("common.created"), cell: (c) => fmtDate(c.createdAt, locale) },
        { header: t("common.actions"), cell: (c) => (
          <div className="flex gap-2">
            <ActionButton url={`/api/admin/contents/${c.id}`} method="PATCH" body={{ published: !c.published }} label={c.published ? t("adm.unpublish") : t("adm.approve")} confirm={t("common.confirm") + " ?"} />
            <ActionButton url={`/api/admin/contents/${c.id}`} method="DELETE" label={t("common.delete")} variant="danger" confirm={t("form.confirmDelete")} />
          </div>
        ) },
      ]} />
    </>
  );
}
