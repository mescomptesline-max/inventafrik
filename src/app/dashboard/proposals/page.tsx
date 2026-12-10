import Link from "next/link";
import { desc, eq, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { inventions, proposals, users } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, fmtUsd } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function ProposalsPage() {
  const user = await requireUser(["inventor", "investor", "partner"]);
  const { t, locale } = await getT();
  const from = alias(users, "from_user");
  const to = alias(users, "to_user");
  const rows = await db.select({ p: proposals, title: inventions.title, slug: inventions.slug, fromName: from.name, toName: to.name })
    .from(proposals).innerJoin(inventions, eq(inventions.id, proposals.inventionId))
    .innerJoin(from, eq(from.id, proposals.fromUserId)).innerJoin(to, eq(to.id, proposals.toUserId))
    .where(or(eq(proposals.toUserId, user.id), eq(proposals.fromUserId, user.id))).orderBy(desc(proposals.createdAt)).limit(200);
  const label = (s: string) => t.d("pstatus", s);
  return (
    <>
      <PageHeader title={t("prop.title")} />
      {rows.length ? (
        <ul className="space-y-4">
          {rows.map(({ p, title, slug, fromName, toName }) => {
            const incoming = p.toUserId === user.id;
            const open = p.status === "submitted" || p.status === "in_review";
            return (
              <li key={p.id} className="card space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-muted">{incoming ? `${t("dash.received")} · ${t("common.from")} ${fromName}` : `${t("dash.sent")} · ${t("common.to")} ${toName}`}</p>
                    <h2 className="mt-1 text-lg">{p.subject}</h2>
                    <p className="text-sm text-muted"><Link href={`/inventions/${slug}`} className="font-semibold text-brand hover:underline">{title}</Link> · {fmtDate(p.createdAt, locale)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge">{t.d("ptype", p.type)}</span>
                    {p.amountUsd && <span className="badge-green">{fmtUsd(p.amountUsd, locale)}</span>}
                    <StatusBadge status={p.status} label={label(p.status)} />
                  </div>
                </div>
                <p className="prose-x">{p.description}</p>
                {p.extra && <p className="prose-x text-muted">{p.extra}</p>}
                {open && (
                  <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                    {incoming ? (
                      <>
                        <ActionButton url={`/api/proposals/${p.id}`} method="PATCH" body={{ action: "accept" }} label={t("prop.accept")} variant="accent" confirm={t("prop.confirmAccept")} />
                        {p.status === "submitted" && <ActionButton url={`/api/proposals/${p.id}`} method="PATCH" body={{ action: "review" }} label={t("prop.review")} />}
                        <ActionButton url={`/api/proposals/${p.id}`} method="PATCH" body={{ action: "reject" }} label={t("prop.reject")} variant="danger" confirm={t("prop.confirmReject")} />
                      </>
                    ) : <ActionButton url={`/api/proposals/${p.id}`} method="PATCH" body={{ action: "withdraw" }} label={t("prop.withdraw")} confirm={t("prop.confirmWithdraw")} />}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : <EmptyState title={t("dash.noProposals")} />}
    </>
  );
}
