import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, sql } from "drizzle-orm";
import { FileText, ExternalLink } from "lucide-react";
import { db } from "@/db";
import { inventionDocuments, inventionMedia, inventions } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { ApiForm } from "@/components/ApiForm";
import { Alert, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { getDomains } from "@/lib/catalog";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { inventionFields } from "@/lib/inventionFields";
import { fmtDate } from "@/lib/services";
import { publicUrl } from "@/lib/storage";
import { uuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function EditInvention({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(["inventor"]);
  if (!uuid.safeParse(id).success) notFound();
  const { t, locale } = await getT();
  // Ownership enforced in the query itself.
  const [inv] = await db.select().from(inventions).where(and(eq(inventions.id, id), eq(inventions.ownerId, user.id))).limit(1);
  if (!inv) notFound();
  const [domains, media, docs, [stats]] = await Promise.all([
    getDomains(locale),
    db.select().from(inventionMedia).where(eq(inventionMedia.inventionId, id)).orderBy(asc(inventionMedia.position), asc(inventionMedia.createdAt)),
    db.select().from(inventionDocuments).where(eq(inventionDocuments.inventionId, id)),
    db.execute<{ v30: number; favs: number; interests: number; proposals: number }>(sql`select
      (select count(*)::int from invention_views where invention_id = ${id} and created_at > now() - interval '30 days') v30,
      (select count(*)::int from favorites where invention_id = ${id}) favs,
      (select count(*)::int from interests where invention_id = ${id}) interests,
      (select count(*)::int from proposals where invention_id = ${id}) proposals`).then((r) => r.rows),
  ]);
  const canSubmit = inv.status === "draft" || inv.status === "rejected";
  const canDelete = ["draft", "rejected", "archived"].includes(inv.status);
  const api = `/api/inventions/${id}`;
  return (
    <>
      <PageHeader title={inv.title} subtitle={`${t("common.updated")} ${fmtDate(inv.updatedAt, locale)}`} actions={
        <>
          <Link href={`/inventions/${inv.slug}`} className="btn-outline btn-sm"><ExternalLink className="size-4" aria-hidden />{t("common.view")}</Link>
          {canSubmit && <ActionButton url={`${api}/status`} body={{ action: "submit" }} label={t("form.submitReview")} variant="accent" confirm={t("form.submitReview") + " ?"} />}
          {inv.status === "archived" ? <ActionButton url={`${api}/status`} body={{ action: "unarchive" }} label={t("form.unarchive")} /> : <ActionButton url={`${api}/status`} body={{ action: "archive" }} label={t("form.archive")} confirm={t("form.confirmArchive")} />}
          {canDelete && <ActionButton url={api} method="DELETE" label={t("common.delete")} variant="danger" confirm={t("form.confirmDelete")} redirectTo="/dashboard/inventions" />}
        </>
      } />
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={inv.status} label={t.d("istatus", inv.status)} />
          {inv.status === "published" && <span className="text-xs text-muted">{t("form.editWarning")}</span>}
        </div>
        {inv.moderationNote && <Alert tone="warn">{t("form.moderationNote")} : {inv.moderationNote}</Alert>}

        <section aria-label={t("form.stats")} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={t("dash.stats.views")} value={inv.views} />
          <StatCard label={t("dash.stats.last30")} value={stats.v30} tone="leaf" />
          <StatCard label={t("dash.stats.favorites")} value={stats.favs} />
          <StatCard label={`${t("dash.stats.interests")} / ${t("dash.stats.proposals")}`} value={`${stats.interests} / ${stats.proposals}`} tone="gold" />
        </section>

        <section className="card p-6">
          <ApiForm action={api} method="PUT" columns={2} submitLabel={t("common.save")} fields={inventionFields(t, locale, domains, inv)} />
        </section>

        <section className="card space-y-5 p-6">
          <h2 className="text-lg">{t("inv.gallery")}</h2>
          {media.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {media.map((m) => (
                <li key={m.id} className="space-y-2 rounded-xl border border-line p-3">
                  {m.kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={publicUrl(m.storageKey)!} alt={m.caption ?? ""} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />
                  ) : <p className="truncate text-xs text-muted">▶ {m.videoUrl}</p>}
                  {m.caption && <p className="truncate text-xs text-muted">{m.caption}</p>}
                  <div className="flex flex-wrap gap-2">
                    {m.kind === "image" && (inv.mainMediaId === m.id ? <span className="badge-green">{t("form.setMain")}</span> : <ActionButton url={`${api}/media`} method="PATCH" body={{ mediaId: m.id, action: "main" }} label={t("form.setMain")} />)}
                    <ActionButton url={`${api}/media?mediaId=${m.id}`} method="DELETE" label={t("common.delete")} variant="danger" confirm={t("form.confirmDelete")} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-6 md:grid-cols-2">
            <ApiForm action={`${api}/media`} submitLabel={t("common.add")} resetOnSuccess fields={[
              { name: "file", label: t("form.addImage"), type: "file", accept: "image/jpeg,image/png,image/webp", required: true },
              { name: "caption", label: t("form.caption"), maxLength: 200 },
            ]} />
            <ApiForm action={`${api}/media`} submitLabel={t("common.add")} resetOnSuccess fields={[
              { name: "videoUrl", label: t("form.addVideo"), type: "url", required: true, placeholder: "https://www.youtube.com/watch?v=…" },
              { name: "caption", label: t("form.caption"), maxLength: 200 },
            ]} />
          </div>
        </section>

        <section className="card space-y-4 p-6">
          <h2 className="text-lg">{t("inv.documents")}</h2>
          <p className="text-sm text-muted">{t("inv.documentsHint")}</p>
          {docs.length > 0 && (
            <ul className="space-y-2">
              {docs.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
                  <a href={`/api/files/document/${d.id}`} className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline"><FileText className="size-4" aria-hidden />{d.filename}</a>
                  <span className="flex items-center gap-2">
                    <span className="badge">{d.kind === "intellectual_property" ? t("form.docIp") : t("form.docTechnical")}</span>
                    <ActionButton url={`${api}/documents?documentId=${d.id}`} method="DELETE" label={t("common.delete")} variant="danger" confirm={t("form.confirmDelete")} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ApiForm action={`${api}/documents`} submitLabel={t("common.upload")} resetOnSuccess columns={2} fields={[
            { name: "file", label: t("form.uploadDoc"), type: "file", accept: "application/pdf,image/jpeg,image/png,image/webp", required: true },
            { name: "kind", label: t("form.docKind"), type: "select", required: true, defaultValue: "technical", options: [{ value: "technical", label: t("form.docTechnical") }, { value: "intellectual_property", label: t("form.docIp") }] },
          ]} />
          <Alert tone="warn">{t("inv.ipWarning")} <Link href="/dashboard/verification" className="underline">{t("dash.verification")}</Link></Alert>
        </section>
      </div>
    </>
  );
}
