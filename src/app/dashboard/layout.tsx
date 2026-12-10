import type { ReactNode } from "react";
import { Bell, CreditCard, Handshake, Heart, LayoutDashboard, Lightbulb, MessagesSquare, ShieldCheck, ScrollText, UserRound } from "lucide-react";
import { Header } from "@/components/Header";
import { SideNav, type NavItem } from "@/components/SideNav";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { unreadMessagesCount } from "@/lib/messaging";
import { unreadCount } from "@/lib/services";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireUser(["inventor", "investor", "partner"]);
  const { t } = await getT();
  const [notifs, msgs] = await Promise.all([unreadCount(user.id), unreadMessagesCount(user.id)]);
  const inventor = user.role === "inventor";
  const items: NavItem[] = [
    { href: "/dashboard", label: t("dash.overview"), icon: <LayoutDashboard />, exact: true },
    { href: "/dashboard/profile", label: t("dash.profile"), icon: <UserRound /> },
    ...(inventor ? [{ href: "/dashboard/inventions", label: t("dash.inventions"), icon: <Lightbulb /> }] : []),
    { href: "/dashboard/interests", label: t("dash.interests"), icon: <Handshake /> },
    { href: "/dashboard/proposals", label: t("dash.proposals"), icon: <ScrollText /> },
    { href: "/dashboard/messages", label: t("dash.messages"), icon: <MessagesSquare />, badge: msgs },
    { href: "/dashboard/favorites", label: t("dash.favorites"), icon: <Heart /> },
    { href: "/dashboard/notifications", label: t("dash.notifications"), icon: <Bell />, badge: notifs },
    ...(inventor ? [{ href: "/dashboard/membership", label: t("dash.membership"), icon: <CreditCard /> }] : []),
    { href: "/dashboard/verification", label: t("dash.verification"), icon: <ShieldCheck /> },
  ];
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="container-x grid flex-1 gap-6 py-8 lg:grid-cols-[250px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start"><SideNav items={items} title={t("dash.title")} /></aside>
        <main id="main" className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
