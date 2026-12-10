import { desc, eq, inArray, sql } from "drizzle-orm";
import { FileText } from "lucide-react";
import { db } from "@/db";
import { inventions, users, verificationDocuments, verifications } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { Alert, EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/ui";
import { VERIFICATION_STATUSES } from "@/lib/constants";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function AdminVerifications({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  await requireUser(["admin"]);
  const sp = await searchParams;
  const { t, locale } = await getT();
  const statusFilter = (VERIFICATION_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as (typeof VERIFICATION_STATUSES)[number]) : undefined;
  const where = statusFilter ? eq(verifications.status, statusFilter) : inArray(verifications.status, ["pending", "in_review", "info_requested"]);
  const size = 15;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(verifications).where(where);
  const pages = Math.max(1, Math.ceil(n / size));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), pages);
  const rows = await db.select({ v: verifications, user: users.name, email: users.email, invention: inventions.title })
    .from(verifications).innerJoin(users, eq(users.id, verifications.userId)).leftJoin(inventions, eq(inventions.id, verifications.inventionId))
    .where(where).orderBy(desc(verifications.createdAt)).limit(size).offset((page - 1) * size);
  const docs = rows.length ? await db.select().from(verificationDocuments).where(inArray(verificationDocuments.verificationId, rows.map((r) => r.v.id))) : [];
  return (
    <>
      <PageHeader title={t("adm.verifications")} subtitle={t("adm.docAudit")} />
      <form method="get" className="mb-6 flex gap-2">
        <select name="status" defaultValue={sp.status ?? ""} className="input max-w-56" aria-label={t("common.status")}>
          <option value="">{t("common.status")}: {t("adm.pendingTotal")}</option>
          {VERIFICATION_STATUSES.map((s) => <option key={s} value={s}>{t.d("vstatus", s)}</option>)}
        </select>
        <button className="btn-primary">{t("common.filter")}</button>
      </form>
      {rows.length === 0 ? <EmptyState title={t("adm.queueEmpty")} /> : (
        <ul className="space-y-4">
          {rows.map(({ v, user, email, invention }) => (
            <li key={v.id} className="card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-brand">{t.d("vtype", v.type)}{invention ? ` — ${invention}` : ""}</p>
                  <p className="text-xs text-muted">{user} · {email} · {fmtDate(v.createdAt, locale, true)}</p>
                </div>
                <StatusBadge status={v.status} label={t.d("vstatus", v.status)} />
              </div>
              {v.note && <p className="prose-x">{v.note}</p>}
              {v.adminNote && <Alert tone="warn">{v.adminNote}</Alert>}
              <ul className="flex flex-wrap gap-2">
                {docs.filter((d) => d.verificationId === v.id).map((d) => (
                  <li key={d.id}><a href={`/api/files/verification/${d.id}`} className="badge hover:bg-brand-100"><FileText className="size-3.5" aria-hidden />{d.filename}</a></li>
                ))}
              </ul>
              {v.status !== "approved" && (
                <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                  {v.status === "pending" && <ActionButton url={`/api/admin/verifications/${v.id}`} method="PATCH" body={{ action: "review" }} label={t("adm.verifyReview")} />}
                  <ActionButton url={`/api/admin/verifications/${v.id}`} method="PATCH" body={{ action: "approve" }} label={t("adm.verifyApprove")} variant="accent" confirm={t("adm.confirmVerifyApprove")} />
                  <ActionButton url={`/api/admin/verifications/${v.id}`} method="PATCH" body={{ action: "info" }} label={t("adm.verifyInfo")} prompt={{ name: "adminNote", label: t("ver.adminNote"), required: true }} />
                  <ActionButton url={`/api/admin/verifications/${v.id}`} method="PATCH" body={{ action: "reject" }} label={t("adm.verifyReject")} variant="danger" confirm={t("adm.confirmReject")} prompt={{ name: "adminNote", label: t("adm.rejectReason"), required: true }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pages={pages} path="/admin/verifications" params={{ status: sp.status }} labels={{ prev: t("common.previous"), next: t("common.next"), page: t("common.page"), of: t("common.of") }} />
    </>
  );
}
