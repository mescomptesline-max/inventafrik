import { desc, eq, inArray } from "drizzle-orm";
import { FileText } from "lucide-react";
import { db } from "@/db";
import { inventions, verificationDocuments, verifications } from "@/db/schema";
import { ApiForm, type Field } from "@/components/ApiForm";
import { Alert, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function VerificationPage() {
  const user = await requireUser(["inventor", "investor", "partner"]);
  const { t, locale } = await getT();
  const list = await db.select({ v: verifications, title: inventions.title }).from(verifications).leftJoin(inventions, eq(inventions.id, verifications.inventionId))
    .where(eq(verifications.userId, user.id)).orderBy(desc(verifications.createdAt));
  const docs = list.length ? await db.select().from(verificationDocuments).where(inArray(verificationDocuments.verificationId, list.map((l) => l.v.id))) : [];
  const mine = user.role === "inventor" ? await db.select({ id: inventions.id, title: inventions.title }).from(inventions).where(eq(inventions.ownerId, user.id)) : [];
  const types = user.role === "inventor" ? (["identity", "organization", "invention", "intellectual_property"] as const) : (["identity", "organization"] as const);
  const fileField: Field = { name: "files", label: t("ver.documents"), type: "file", multiple: true, required: true, accept: "application/pdf,image/jpeg,image/png,image/webp" };
  return (
    <>
      <PageHeader title={t("ver.title")} subtitle={t("ver.intro")} />
      <div className="space-y-6">
        <Alert tone="warn">{t("inv.ipWarning")}</Alert>
        <section className="card p-6">
          <h2 className="mb-4 text-lg">{t("ver.new")}</h2>
          <ApiForm action="/api/verifications" columns={2} submitLabel={t("ver.submit")} successMessage={t("ver.sent")} resetOnSuccess fields={[
            { name: "type", label: t("ver.type"), type: "select", required: true, defaultValue: "identity", options: types.map((v) => ({ value: v, label: t.d("vtype", v) })) },
            ...(mine.length ? [{ name: "inventionId", label: t("ver.invention"), type: "select" as const, options: mine.map((m) => ({ value: m.id, label: m.title })) }] : []),
            fileField,
            { name: "note", label: t("ver.note"), type: "textarea", rows: 3, wide: true, maxLength: 2000 },
          ]} />
        </section>
        <section className="space-y-4">
          {list.length === 0 && <EmptyState title={t("ver.empty")} />}
          {list.map(({ v, title }) => (
            <div key={v.id} className="card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-brand">{t.d("vtype", v.type)}{title ? ` — ${title}` : ""}</p>
                <StatusBadge status={v.status} label={t.d("vstatus", v.status)} />
              </div>
              <p className="text-xs text-muted">{fmtDate(v.createdAt, locale, true)}</p>
              {v.adminNote && <Alert tone="warn">{t("ver.adminNote")} : {v.adminNote}</Alert>}
              <ul className="flex flex-wrap gap-2">
                {docs.filter((d) => d.verificationId === v.id).map((d) => (
                  <li key={d.id}><a href={`/api/files/verification/${d.id}`} className="badge hover:bg-brand-100"><FileText className="size-3.5" aria-hidden />{d.filename}</a></li>
                ))}
              </ul>
              {v.status === "info_requested" && (
                <details className="rounded-xl border border-line p-4" open>
                  <summary className="cursor-pointer text-sm font-bold text-brand">{t("ver.respond")}</summary>
                  <div className="mt-4"><ApiForm action="/api/verifications" extra={{ verificationId: v.id }} submitLabel={t("ver.submit")} successMessage={t("ver.sent")} fields={[fileField]} /></div>
                </details>
              )}
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
