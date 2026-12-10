import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { contactMessages, inventions, reports, users } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function AdminReports() {
  await requireUser(["admin"]);
  const { t, locale } = await getT();
  const [rows, msgs] = await Promise.all([
    db.select({ r: reports, reporter: users.name }).from(reports).innerJoin(users, eq(users.id, reports.reporterId)).orderBy(desc(reports.createdAt)).limit(100),
    db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt)).limit(50),
  ]);
  const slugs = new Map((await db.select({ id: inventions.id, slug: inventions.slug, title: inventions.title }).from(inventions)).map((i) => [i.id, i]));
  return (
    <>
      <PageHeader title={t("adm.reports")} />
      {rows.length === 0 ? <EmptyState title={t("adm.queueEmpty")} /> : (
        <ul className="space-y-4">
          {rows.map(({ r, reporter }) => {
            const inv = r.targetType === "invention" ? slugs.get(r.targetId) : undefined;
            return (
              <li key={r.id} className="card space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-brand">{r.reason}</p>
                  <StatusBadge status={r.status} label={t.d("rstatus", r.status)} />
                </div>
                <p className="text-xs text-muted">{t("adm.reporter")} {reporter} · {r.targetType} · {fmtDate(r.createdAt, locale, true)} {inv && <>· <Link className="font-semibold text-brand underline" href={`/inventions/${inv.slug}`}>{inv.title}</Link></>}</p>
                {r.details && <p className="prose-x">{r.details}</p>}
                {(r.status === "open" || r.status === "reviewing") && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {r.status === "open" && <ActionButton url={`/api/admin/reports/${r.id}`} method="PATCH" body={{ action: "reviewing" }} label={t("adm.reviewing")} />}
                    <ActionButton url={`/api/admin/reports/${r.id}`} method="PATCH" body={{ action: "resolved" }} label={t("adm.resolve")} variant="accent" confirm={t("common.confirm") + " ?"} />
                    <ActionButton url={`/api/admin/reports/${r.id}`} method="PATCH" body={{ action: "dismissed" }} label={t("adm.dismiss")} confirm={t("common.confirm") + " ?"} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <h2 className="mb-3 mt-10 text-xl">{t("adm.contactMessages")}</h2>
      {msgs.length === 0 ? <EmptyState title={t("common.noResults")} /> : (
        <ul className="space-y-3">
          {msgs.map((m) => (
            <li key={m.id} className={`card space-y-1 p-5 ${m.handled ? "opacity-60" : ""}`}>
              <p className="font-bold text-brand">{m.subject}</p>
              <p className="text-xs text-muted">{m.name} · <a className="underline" href={`mailto:${m.email}`}>{m.email}</a> · {fmtDate(m.createdAt, locale, true)}</p>
              <p className="prose-x">{m.body}</p>
              {!m.handled && <ActionButton url={`/api/admin/reports/${m.id}`} method="PATCH" body={{ action: "handled" }} label={t("adm.markHandled")} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
