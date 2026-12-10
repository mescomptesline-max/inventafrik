import type { ReactNode } from "react";
import {
  BadgeCheck, BarChart3, BookOpen, CreditCard, FileClock, Flag, Gavel, Globe2, LayoutDashboard, Lightbulb, Languages, ScrollText, Settings, ShieldCheck,
  Building2, TrendingUp, Users, Rocket, Tags,
} from "lucide-react";
import { Header } from "@/components/Header";
import { SideNav, type NavItem } from "@/components/SideNav";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireUser(["admin"]);
  const { t } = await getT();
  const items: NavItem[] = [
    { href: "/admin", label: t("adm.dashboard"), icon: <LayoutDashboard />, exact: true },
    { href: "/admin/users", label: t("adm.users"), icon: <Users /> },
    { href: "/admin/inventors", label: t("adm.inventors"), icon: <Rocket /> },
    { href: "/admin/investors", label: t("adm.investors"), icon: <TrendingUp /> },
    { href: "/admin/partners", label: t("adm.partners"), icon: <Building2 /> },
    { href: "/admin/inventions", label: t("adm.inventions"), icon: <Lightbulb /> },
    { href: "/admin/moderation", label: t("adm.moderation"), icon: <Gavel /> },
    { href: "/admin/verifications", label: t("adm.verifications"), icon: <ShieldCheck /> },
    { href: "/admin/memberships", label: t("adm.memberships"), icon: <CreditCard /> },
    { href: "/admin/proposals", label: t("adm.proposals"), icon: <ScrollText /> },
    { href: "/admin/reports", label: t("adm.reports"), icon: <Flag /> },
    { href: "/admin/stats", label: t("adm.stats"), icon: <BarChart3 /> },
    { href: "/admin/audit", label: t("adm.audit"), icon: <FileClock /> },
    { href: "/admin/domains", label: t("adm.domains"), icon: <Tags /> },
    { href: "/admin/contents", label: t("adm.contents"), icon: <BookOpen /> },
    { href: "/admin/translations", label: t("adm.translations"), icon: <Languages /> },
    { href: "/admin/settings", label: t("adm.settings"), icon: <Settings /> },
  ];
  void BadgeCheck; void Globe2;
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="container-x grid flex-1 gap-6 py-8 lg:grid-cols-[250px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto"><SideNav items={items} title={t("adm.title")} /></aside>
        <main id="main" className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
