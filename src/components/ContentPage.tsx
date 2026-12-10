import { Alert } from "@/components/ui";
import { getPublishedContent } from "@/lib/content";
import { getT } from "@/lib/i18n";

/** Page whose text is editable from the admin (contents table, slug) with bundled translated defaults. */
export async function ContentPage({ slug, titleKey, bodyKey, legal }: { slug: string; titleKey: "legal.privacy.title" | "legal.terms.title" | "about.title"; bodyKey?: "legal.privacy.body" | "legal.terms.body"; legal?: boolean }) {
  const { t, locale } = await getT();
  const c = await getPublishedContent(slug, locale);
  return (
    <div className="container-x max-w-3xl py-12 sm:py-16">
      <h1 className="mb-6 text-3xl sm:text-4xl">{c?.title ?? t(titleKey)}</h1>
      {legal && !c && <div className="mb-6"><Alert tone="warn">{t("legal.draft")}</Alert></div>}
      {c ? <p className="prose-x">{c.body}</p> : bodyKey ? <p className="prose-x">{t(bodyKey)}</p> : (
        <div className="space-y-5">
          <p className="text-lg font-semibold leading-8 text-brand">{t("about.lead")}</p>
          <p className="prose-x">{t("about.p1")}</p>
          <p className="prose-x">{t("about.p2")}</p>
          <p className="prose-x">{t("about.p3")}</p>
          <h2 className="pt-4 text-2xl">{t("about.values")}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {(["v1", "v2", "v3", "v4"] as const).map((k) => <li key={k} className="card p-4 text-sm font-bold text-brand">{t(`about.${k}`)}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
