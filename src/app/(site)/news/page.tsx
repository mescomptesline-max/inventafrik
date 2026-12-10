import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { listPublishedContents } from "@/lib/content";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function NewsPage() {
  const { t, locale } = await getT();
  const items = await listPublishedContents(locale, 50);
  return (
    <div className="container-x py-12 sm:py-16">
      <PageHeader title={t("home.news.title")} />
      {items.length ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.map((n) => (
            <Link key={n.id} href={`/news/${n.slug}`} className="card card-hover p-6">
              <span className="badge-green">{t.d("ckind", n.kind)}</span>
              <h2 className="mt-3 text-lg">{n.title}</h2>
              <p className="mt-2 line-clamp-3 text-sm text-ink/75">{n.body}</p>
              <p className="mt-4 text-xs text-muted">{fmtDate(n.publishedAt, locale)}</p>
            </Link>
          ))}
        </div>
      ) : <EmptyState title={t("home.news.empty")} />}
    </div>
  );
}
