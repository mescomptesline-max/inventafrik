"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";

export function MobileMenu({ links, menuLabel, closeLabel, children }: { links: { href: string; label: string }[]; menuLabel: string; closeLabel: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Close on navigation: adjust state during render (React-recommended pattern)
  // instead of a synchronous setState in an effect.
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) { setPrevPathname(pathname); setOpen(false); }
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  return (
    <div className="xl:hidden">
      <button type="button" className="btn-outline btn-sm !min-h-11 !px-3" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((o) => !o)} aria-label={open ? closeLabel : menuLabel}>
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>
      {open && (
        <div id="mobile-nav" className="fixed inset-x-0 top-[72px] bottom-0 z-40 overflow-y-auto bg-white px-4 pb-10 pt-4 animate-fade-up">
          <nav className="flex flex-col" aria-label="Mobile">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className={`rounded-xl px-4 py-3.5 text-base font-semibold ${pathname === l.href ? "bg-brand-50 text-brand" : "text-brand/85"}`}>{l.label}</Link>
            ))}
          </nav>
          <div className="mt-4 border-t border-line pt-4">{children}</div>
        </div>
      )}
    </div>
  );
}
