import Link from "next/link";
import { BadgeCheck, MapPin, ShieldCheck } from "lucide-react";
import type { CardItem } from "@/lib/catalog";
import { countryName } from "@/lib/constants";
import type { TFn } from "@/lib/i18n/core";
import { fmtDate } from "@/lib/services";
import { DomainIcon } from "./ui";

export function InventionCard({ item, t, locale, domainIcon }: { item: CardItem; t: TFn; locale: string; domainIcon?: string }) {
  return (
    <article className="card card-hover group flex flex-col overflow-hidden">
      <Link href={`/inventions/${item.slug}`} className="relative block aspect-[16/10] overflow-hidden bg-brand-50" aria-label={item.title}>
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <span className="grid size-full place-items-center bg-gradient-to-br from-brand-50 to-brand-100 text-brand/40"><DomainIcon name={domainIcon ?? "lightbulb"} className="size-14" /></span>
        )}
        <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="badge bg-white/95 shadow-sm">{t.d("stage", item.stage)}</span>
          {item.isDemo && <span className="badge-gold shadow-sm">{t("common.demo")}</span>}
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted">
          <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{countryName(item.country, locale)}</span>
          {item.domainName && <span className="text-leaf-700">{item.domainName}</span>}
        </div>
        <h3 className="line-clamp-2 text-lg leading-snug"><Link href={`/inventions/${item.slug}`} className="hover:text-brand-600">{item.title}</Link></h3>
        <p className="line-clamp-3 text-sm text-ink/75">{item.summary}</p>
        <div className="flex flex-wrap gap-1.5">
          {item.needs.slice(0, 4).map((n) => <span key={n} className="badge-green">{t.d("need", n)}</span>)}
          {item.verified && <span className="badge-gold" title={t("catalog.verified")}><BadgeCheck className="size-3.5" aria-hidden />{t("common.verifiedBadge")}</span>}
          {item.ipVerified && <span className="badge-gold" title={t("catalog.ipVerified")}><ShieldCheck className="size-3.5" aria-hidden />PI</span>}
        </div>
        <div className="mt-auto flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
          <span>{item.inventorName ?? t("common.anonymous")}</span>
          <time dateTime={item.publishedAt?.toISOString()}>{fmtDate(item.publishedAt, locale)}</time>
        </div>
      </div>
    </article>
  );
}
