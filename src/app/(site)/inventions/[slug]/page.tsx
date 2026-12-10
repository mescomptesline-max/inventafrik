import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { BadgeCheck, FileText, Lock, MapPin, ShieldAlert, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { favorites, interests, inventionDocuments, inventionViews, inventions, proposals } from "@/db/schema";
import { ApiForm } from "@/components/ApiForm";
import { FavoriteButton } from "@/components/FavoriteButton";
import { Alert, StatusBadge } from "@/components/ui";
import { getInventionForViewer } from "@/lib/catalog";
import { PROPOSAL_TYPES, countryName } from "@/lib/constants";
import { getT } from "@/lib/i18n";
import { getSessionUser } from "@/lib/auth";
import { fmtDate, fmtUsd } from "@/lib/services";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { locale } = await getT();
  const d = await getInventionForViewer(slug, null, locale); // public fields only
  return d ? { title: d.pub.title, description: d.pub.summary.slice(0, 160) } : { title: "InventAfrik" };
}

function Section({ title, children }: { title: string; children: string | null | undefined }) {
  if (!children?.trim()) return null;
  return <section><h2 className="mb-2 text-lg">{title}</h2><p className="prose-x">{children}</p></section>;
}

export default async function InventionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t, locale } = await getT();
  const user = await getSessionUser();
  const data = await getInventionForViewer(slug, user, locale);
  if (!data) notFound();
  const { pub, detail, isOwner, moderationNote } = data;

  // Real popularity metric: every non-owner view of a published invention is recorded.
  if (pub.status === "published" && !isOwner) {
    await db.insert(inventionViews).values({ inventionId: pub.id, viewerId: user?.id ?? null });
    await db.update(inventions).set({ views: sql`${inventions.views} + 1` }).where(eq(inventions.id, pub.id));
  }

  const canAct = Boolean(user) && !isOwner && pub.status === "published";
  const [fav, hasInterest, accepted, docs] = await Promise.all([
    user ? db.select().from(favorites).where(and(eq(favorites.userId, user.id), eq(favorites.inventionId, pub.id))).limit(1) : [],
    user ? db.select().from(interests).where(and(eq(interests.fromUserId, user.id), eq(interests.inventionId, pub.id))).limit(1) : [],
    user ? db.select({ id: proposals.id }).from(proposals).where(and(eq(proposals.inventionId, pub.id), eq(proposals.fromUserId, user.id), eq(proposals.status, "accepted"))).limit(1) : [],
    isOwner ? db.select().from(inventionDocuments).where(eq(inventionDocuments.inventionId, pub.id)) : [],
  ]);
  const docList = isOwner ? docs : accepted.length ? await db.select().from(inventionDocuments).where(eq(inventionDocuments.inventionId, pub.id)) : [];
  const images = pub.media.filter((m) => m.kind === "image" && m.url);
  const videos = pub.media.filter((m) => m.kind === "video" && m.videoUrl);
  const main = images.find((m) => m.isMain) ?? images[0];
  const investorLike = user?.role === "investor" || user?.role === "partner";
  const next = encodeURIComponent(`/inventions/${pub.slug}`);

  return (
    <div className="container-x py-10 sm:py-14">
      <nav className="mb-6 text-xs font-semibold text-muted" aria-label="Breadcrumb">
        <Link href="/inventions" className="hover:text-brand">{t("nav.discover")}</Link> / <span className="text-brand">{pub.title}</span>
      </nav>

      {pub.status !== "published" && (
        <div className="mb-6 space-y-2">
          <Alert tone="warn">{t("inv.notPublished")} — <StatusBadge status={pub.status} label={t.d("istatus", pub.status)} /></Alert>
          {moderationNote && <Alert tone="warn">{t("form.moderationNote")} : {moderationNote}</Alert>}
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
        <article className="min-w-0 space-y-8">
          <header>
            <div className="mb-3 flex flex-wrap gap-2">
              <span className="badge">{t.d("stage", pub.stage)}</span>
              {pub.domainName && <span className="badge-green">{pub.domainName}</span>}
              {pub.verified && <span className="badge-gold"><BadgeCheck className="size-3.5" aria-hidden />{t("catalog.verified")}</span>}
              {pub.ipVerified && <span className="badge-gold"><ShieldCheck className="size-3.5" aria-hidden />{t("catalog.ipVerified")}</span>}
              {pub.isDemo && <span className="badge-gold">{t("common.demo")}</span>}
            </div>
            <h1 className="text-3xl sm:text-4xl">{pub.title}</h1>
            <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted"><MapPin className="size-4" aria-hidden />{[pub.city, countryName(pub.country, locale)].filter(Boolean).join(", ")}</p>
          </header>

          {(main || videos.length > 0) && (
            <section aria-label={t("inv.gallery")} className="space-y-3">
              {main && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={main.url!} alt={main.caption ?? pub.title} className="aspect-[16/10] w-full rounded-2xl border border-line object-cover" />
              )}
              {images.length > 1 && (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {images.filter((m) => m.id !== main?.id).map((m) => (
                    <a key={m.id} href={m.url!} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={m.url!} alt={m.caption ?? ""} loading="lazy" className="aspect-[4/3] w-full rounded-xl border border-line object-cover" />
                    </a>
                  ))}
                </div>
              )}
              {videos.map((v) => (
                <iframe key={v.id} src={v.videoUrl!} title={v.caption ?? pub.title} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
                  sandbox="allow-scripts allow-same-origin allow-presentation" className="aspect-video w-full rounded-2xl border border-line" />
              ))}
            </section>
          )}

          <p className="text-lg leading-8 text-ink/85">{pub.summary}</p>

          {pub.needs.length > 0 && (
            <section>
              <h2 className="mb-2 text-lg">{t("inv.needs")}</h2>
              <div className="flex flex-wrap gap-2">{pub.needs.map((n) => <span key={n} className="badge-green">{t.d("need", n)}</span>)}</div>
            </section>
          )}

          {detail ? (
            <div className="space-y-7">
              <Section title={t("inv.description")}>{detail.description}</Section>
              <Section title={t("inv.problem")}>{detail.problem}</Section>
              <Section title={t("inv.solution")}>{detail.solution}</Section>
              <Section title={t("inv.specs")}>{detail.technicalSpecs}</Section>
              <Section title={t("inv.field")}>{detail.applicationField}</Section>
              {pub.needs.includes("financing") && (
                <Section title={t("inv.financing")}>{[detail.financingAmountUsd ? `${t("inv.fundingAmount")} : ${fmtUsd(detail.financingAmountUsd, locale)}` : "", detail.needsDetails].filter(Boolean).join("\n")}</Section>
              )}
              {pub.needs.includes("license") && <Section title={t("inv.licensing")}>{detail.licenseTerms}</Section>}
              <Section title={t("inv.ip")}>{detail.ipDeclaration ? `${t("inv.ipDeclared")} : ${detail.ipDeclaration}` : null}</Section>
              <Alert tone="warn"><span className="inline-flex items-start gap-2"><ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{t("inv.ipWarning")}</span></Alert>

              <section>
                <h2 className="mb-2 flex items-center gap-2 text-lg"><Lock className="size-4 text-leaf" aria-hidden />{t("inv.documents")}</h2>
                {docList.length ? (
                  <ul className="space-y-2">
                    {docList.map((d) => (
                      <li key={d.id}><a href={`/api/files/document/${d.id}`} className="card flex items-center gap-3 p-3 text-sm font-semibold text-brand hover:bg-brand-50"><FileText className="size-4" aria-hidden />{d.filename}</a></li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-muted">{t("inv.requestAccess")}</p>}
              </section>
            </div>
          ) : (
            <div className="card flex flex-col items-start gap-4 border-brand/20 bg-brand-50 p-6">
              <Lock className="size-6 text-brand" aria-hidden />
              <p className="text-sm font-semibold text-brand">{t("inv.loginToView")}</p>
              <div className="flex flex-wrap gap-2">
                <Link href={`/login?next=${next}`} className="btn-primary">{t("nav.login")}</Link>
                <Link href="/register" className="btn-accent">{t("nav.join")}</Link>
              </div>
              <p className="text-xs text-muted">{t("inv.ipWarning")}</p>
            </div>
          )}
        </article>

        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <div className="card space-y-3 p-5 text-sm">
            <Fact label={t("catalog.originCountry")} value={countryName(pub.country, locale)} />
            {pub.region && <Fact label={t("common.region")} value={t.d("region", pub.region)} />}
            <Fact label={t("inv.maturity")} value={t.d("stage", pub.stage)} />
            {pub.domainName && <Fact label={t("common.domain")} value={pub.domainName} />}
            <Fact label={t("catalog.publishedOn")} value={fmtDate(pub.publishedAt, locale)} />
          </div>

          <div className="card space-y-1 p-5">
            <h2 className="text-sm uppercase tracking-wide text-muted">{t("inv.inventor")}</h2>
            <p className="font-bold text-brand">{pub.inventorName ?? t("common.anonymous")}</p>
            {detail?.inventor.organization && <p className="text-sm text-muted">{detail.inventor.organization}</p>}
            {detail?.inventor.headline && <p className="text-sm text-muted">{detail.inventor.headline}</p>}
            {detail && <Link href={`/members/${detail.inventor.id}`} className="inline-block pt-2 text-xs font-bold text-leaf-700 hover:underline">{t("common.view")} →</Link>}
          </div>

          <div className="card space-y-3 p-5">
            {isOwner && <Alert>{t("inv.ownerNote")} <Link href={`/dashboard/inventions/${pub.id}`} className="underline">{t("common.edit")}</Link></Alert>}
            {!user && pub.status === "published" && <Link href={`/login?next=${next}`} className="btn-primary w-full">{t("nav.login")}</Link>}
            {canAct && user && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <FavoriteButton inventionId={pub.id} initial={fav.length > 0} addLabel={t("inv.favorite")} removeLabel={t("inv.unfavorite")} />
                </div>
                {investorLike ? (
                  <div className="space-y-2">
                    <Disclosure title={t("inv.contact")}>
                      <ApiForm action="/api/conversations" extra={{ inventionId: pub.id }} fields={[{ name: "body", label: t("inv.firstMessage"), type: "textarea", required: true, rows: 4, maxLength: 5000 }]}
                        submitLabel={t("common.send")} redirectTo="/dashboard/messages/{id}" successMessage={t("inv.contactSent")} />
                    </Disclosure>
                    <Disclosure title={t("inv.interest")}>
                      {hasInterest.length ? <p className="text-sm font-semibold text-leaf-700">{t("inv.interestSent")}</p> : (
                        <ApiForm action="/api/interests" extra={{ inventionId: pub.id }} fields={[{ name: "message", label: t("inv.interestMessage"), type: "textarea", rows: 3, maxLength: 1500 }]}
                          submitLabel={t("inv.interest")} successMessage={t("inv.interestSent")} />
                      )}
                    </Disclosure>
                    <Disclosure title={t("inv.propose")}>
                      <ApiForm action="/api/proposals" extra={{ inventionId: pub.id }} successMessage={t("inv.proposalSent")} resetOnSuccess submitLabel={t("common.send")} fields={[
                        { name: "type", label: t("prop.type"), type: "select", required: true, defaultValue: "investment", options: PROPOSAL_TYPES.map((p) => ({ value: p, label: t.d("ptype", p) })) },
                        { name: "subject", label: t("prop.subject"), required: true, maxLength: 160 },
                        { name: "description", label: t("prop.description"), type: "textarea", required: true, rows: 4, maxLength: 6000 },
                        { name: "amountUsd", label: t("prop.amount"), type: "number" },
                        { name: "extra", label: t("prop.extra"), type: "textarea", rows: 3, maxLength: 3000 },
                      ]} />
                    </Disclosure>
                  </div>
                ) : <p className="text-xs text-muted">{t("inv.rolesOnly")}</p>}
                <Disclosure title={t("inv.report")} subtle>
                  <ApiForm action="/api/reports" extra={{ targetType: "invention", targetId: pub.id }} successMessage={t("inv.reportSent")} resetOnSuccess submitLabel={t("common.send")}
                    fields={[{ name: "reason", label: t("inv.reportReason"), required: true, maxLength: 200 }, { name: "details", label: t("common.description"), type: "textarea", rows: 3, maxLength: 2000 }]} />
                </Disclosure>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-muted">{label}</dt><dd className="text-right font-semibold text-brand">{value}</dd></div>;
}

function Disclosure({ title, children, subtle }: { title: string; children: React.ReactNode; subtle?: boolean }) {
  return (
    <details className={`group rounded-xl border ${subtle ? "border-transparent" : "border-line"} bg-white`}>
      <summary className={`cursor-pointer list-none rounded-xl px-4 py-3 text-sm font-bold ${subtle ? "text-xs text-muted" : "text-brand hover:bg-brand-50"}`}>{title}</summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}
