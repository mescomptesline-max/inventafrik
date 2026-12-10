import Link from "next/link";
import { Bell, LayoutDashboard, ShieldCheck } from "lucide-react";
import { getSessionUser, homeFor } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { unreadCount } from "@/lib/services";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { Logo } from "./Logo";
import { LogoutButton } from "./LogoutButton";
import { MobileMenu } from "./MobileMenu";

export async function Header() {
  const { t, locale } = await getT();
  const user = await getSessionUser();
  const unread = user ? await unreadCount(user.id) : 0;
  const links = [
    { href: "/", label: t("nav.home") },
    { href: "/inventions", label: t("nav.discover") },
    { href: "/inventors", label: t("nav.inventors") },
    { href: "/investors", label: t("nav.investors") },
    { href: "/partners", label: t("nav.partners") },
    { href: "/about", label: t("nav.about") },
    { href: "/contact", label: t("nav.contact") },
  ];
  const auth = user ? (
    <>
      <Link href={homeFor(user.role)} className="btn-outline btn-sm">
        {user.role === "admin" ? <ShieldCheck className="size-4" aria-hidden /> : <LayoutDashboard className="size-4" aria-hidden />}
        {user.role === "admin" ? t("nav.admin") : t("nav.dashboard")}
      </Link>
      {user.role !== "admin" && (
        <Link href="/dashboard/notifications" className="relative btn-ghost btn-sm" aria-label={t("dash.notifications")}>
          <Bell className="size-4" aria-hidden />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-leaf px-1 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
        </Link>
      )}
      <LogoutButton label={t("nav.logout")} />
    </>
  ) : (
    <>
      <Link href="/login" className="btn-ghost btn-sm">{t("nav.login")}</Link>
      <Link href="/register" className="btn-accent btn-sm">{t("nav.join")}</Link>
    </>
  );
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-white/90 backdrop-blur-md">
      <div className="container-x flex h-[72px] items-center justify-between gap-4">
        <Link href="/" aria-label="InventAfrik" className="shrink-0"><Logo locale={locale} className="h-11 sm:h-12" /></Link>
        <nav className="hidden items-center gap-1 xl:flex" aria-label="Main">
          {links.map((l) => <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-[13px] font-semibold text-brand/85 transition hover:bg-brand-50 hover:text-brand">{l.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-2 xl:flex">
          <LocaleSwitcher current={locale} />
          {auth}
        </div>
        <MobileMenu links={links} menuLabel={t("nav.menu")} closeLabel={t("common.close")}>
          <div className="flex flex-wrap items-center gap-2 pt-2">{auth}</div>
          <div className="pt-2"><LocaleSwitcher current={locale} /></div>
        </MobileMenu>
      </div>
    </header>
  );
}
