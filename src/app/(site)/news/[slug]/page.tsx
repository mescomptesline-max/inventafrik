import { notFound } from "next/navigation";
import { getPublishedContent } from "@/lib/content";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function NewsItem({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t, locale } = await getT();
  const c = await getPublishedContent(slug, locale);
  if (!c || c.kind === "page") notFound();
  return (
    <article className="container-x max-w-3xl py-12 sm:py-16">
      <span className="badge-green">{t.d("ckind", c.kind)}</span>
      <h1 className="mt-3 text-3xl sm:text-4xl">{c.title}</h1>
      <p className="mt-2 text-xs text-muted">{fmtDate(c.publishedAt, locale)}</p>
      <p className="prose-x mt-6">{c.body}</p>
    </article>
  );
}
