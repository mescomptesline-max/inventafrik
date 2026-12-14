import type { Locale } from "@/lib/constants";

/** Official bilingual InventAfrik identity. The assets are served as static files. */
export function Logo({ locale, className = "h-12" }: { locale: Locale; className?: string }) {
  const file = locale === "fr" ? "/brand/logo-fr.webp" : "/brand/logo-en.webp";
  const tagline = locale === "fr"
    ? "Connecter les inventeurs africains !"
    : "Connecting African Inventors!";

  return (
    // Static brand asset served as-is; next/image optimization is not wired for the Worker target.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={file}
      alt={`InventAfrik — ${tagline}`}
      className={`${className} w-auto object-contain`}
      decoding="async"
      fetchPriority="high"
    />
  );
}
