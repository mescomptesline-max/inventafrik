import Link from "next/link";
import { getT } from "@/lib/i18n";
import { Logo } from "./Logo";

export async function Footer() {
  const { t, locale } = await getT();
  const col = (title: string, items: [string, string][]) => (
    <div>
      <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] !text-white/60">{title}</h2>
      <ul className="space-y-2 text-sm">
        {items.map(([href, label]) => <li key={href}><Link href={href} className="text-white/85 transition hover:text-white">{label}</Link></li>)}
      </ul>
    </div>
  );
  return (
    <footer className="mt-auto bg-brand text-white">
      <div className="container-x grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <span className="inline-block rounded-xl bg-white px-4 py-3"><Logo locale={locale} className="h-12" /></span>
          <p className="max-w-xs text-sm text-white/75">{t("footer.about")}</p>
        </div>
        {col(t("footer.platform"), [["/inventions", t("nav.discover")], ["/inventors", t("nav.inventors")], ["/investors", t("nav.investors")], ["/partners", t("nav.partners")]])}
        {col("InventAfrik", [["/about", t("nav.about")], ["/news", t("nav.news")], ["/contact", t("nav.contact")], ["/register", t("nav.join")]])}
        {col(t("footer.legal"), [["/privacy", t("footer.privacy")], ["/terms", t("footer.terms")]])}
      </div>
      <div className="border-t border-white/15">
        <div className="container-x flex flex-wrap items-center justify-between gap-2 py-5 text-xs text-white/70">
          <p>© {new Date().getFullYear()} InventAfrik. {t("footer.rights")}</p>
          <p className="font-semibold italic text-white/85">{t("app.tagline")}</p>
        </div>
      </div>
    </footer>
  );
}
