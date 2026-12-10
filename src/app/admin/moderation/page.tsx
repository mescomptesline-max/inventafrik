import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { domains, inventions, users } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { Alert, EmptyState, PageHeader } from "@/components/ui";
import { countryName } from "@/lib/constants";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function Moderation() {
  await requireUser(["admin"]);
  const { t, locale } = await getT();
  const rows = await db.select({ i: inventions, owner: users.name, email: users.email, domain: locale === "fr" ? domains.nameFr : domains.nameEn })
    .from(inventions).innerJoin(users, eq(users.id, inventions.ownerId)).leftJoin(domains, eq(domains.id, inventions.domainId))
    .where(eq(inventions.status, "pending")).orderBy(asc(inventions.updatedAt)).limit(50);
  return (
    <>
      <PageHeader title={t("adm.moderation")} subtitle={`${rows.length} ${t("adm.pendingTotal")} — ${t("adm.moderationHint")}`} />
      {rows.length === 0 ? <EmptyState title={t("adm.queueEmpty")} /> : (
        <ul className="space-y-5">
          {rows.map(({ i, owner, email, domain }) => (
            <li key={i.id} className="card space-y-4 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-xl">{i.title}</h2>
                  <p className="text-sm text-muted">{owner} · {email} · {countryName(i.country, locale)} · {domain ?? "—"} · {t.d("stage", i.stage)} · {fmtDate(i.updatedAt, locale)}</p>
                </div>
                <Link href={`/inventions/${i.slug}`} className="btn-outline btn-sm">{t("adm.openInvention")}</Link>
              </div>
              <p className="prose-x font-semibold">{i.summary}</p>
              <details className="rounded-xl bg-ivory p-4">
                <summary className="cursor-pointer text-sm font-bold text-brand">{t("inv.description")}</summary>
                <div className="mt-3 space-y-3">
                  <p className="prose-x">{i.description}</p>
                  {i.problem && <p className="prose-x"><b>{t("inv.problem")} :</b> {i.problem}</p>}
                  {i.solution && <p className="prose-x"><b>{t("inv.solution")} :</b> {i.solution}</p>}
                  {i.ipDeclaration && <p className="prose-x"><b>{t("inv.ip")} :</b> {i.ipDeclaration}</p>}
                </div>
              </details>
              <Alert tone="info">{t("inv.ipWarning")}</Alert>
              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                <ActionButton url={`/api/admin/inventions/${i.id}`} method="PATCH" body={{ action: "approve" }} label={t("adm.approve")} variant="accent" confirm={t("adm.confirmApprove")} />
                <ActionButton url={`/api/admin/inventions/${i.id}`} method="PATCH" body={{ action: "reject" }} label={t("adm.reject")} variant="danger" confirm={t("adm.confirmReject")} prompt={{ name: "note", label: t("adm.rejectReason"), required: true }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
