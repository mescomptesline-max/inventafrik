"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = { href: string; label: string; icon: ReactNode; badge?: number; exact?: boolean };

export function SideNav({ items, title }: { items: NavItem[]; title: string }) {
  const path = usePathname();
  return (
    <nav aria-label={title} className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
      {items.map((i) => {
        const active = i.exact ? path === i.href : path === i.href || path.startsWith(`${i.href}/`);
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition ${active ? "bg-brand text-white shadow-sm" : "text-brand/80 hover:bg-white hover:text-brand"}`}>
            <span className="shrink-0 [&>svg]:size-4">{i.icon}</span>
            <span>{i.label}</span>
            {!!i.badge && i.badge > 0 && <span className={`ml-auto grid min-w-5 place-items-center rounded-full px-1.5 text-[10px] font-bold ${active ? "bg-white text-brand" : "bg-leaf text-white"}`}>{i.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
