/* eslint-disable @next/next/no-img-element */
import type { Locale } from "@/lib/constants";

/** Official bilingual InventAfrik identity. The assets are served as static files. */
export function Logo({ locale, className = "h-12" }: { locale: Locale; className?: string }) {
  const file = locale === "fr" ? "/brand/logo-fr.webp" : "/brand/logo-en.webp";
  const tagline = locale === "fr"
    ? "Connecter les inventeurs africains !"
    : "Connecting African Inventors!";

  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={file}
      alt={`InventAfrik — ${tagline}`}
      className={`${className} w-auto object-contain`}
      decoding="async"
      fetchPriority="high"
    />
  );
}
