import Link from "next/link";
import { sql } from "drizzle-orm";
import { Bell, Eye, Handshake, Heart, Lightbulb, MessagesSquare, ScrollText, Hourglass } from "lucide-react";
import { db } from "@/db";
import { Alert, PageHeader, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { unreadMessagesCount } from "@/lib/messaging";
import { getActiveMembership, getSettings, unreadCount } from "@/lib/services";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function DashboardHome() {
  const user = await requireUser(["inventor", "investor", "partner"]);
  const { t, locale } = await getT();
  const uid = user.id;
  const [[s], notifs, msgs, [profile], membership, settings] = await Promise.all([
    db.execute<{ total: number; published: number; pending: number; views: number; views30: number; favs: number; interests: number; open_proposals: number; my_favs: number; sent_proposals: number; sent_interests: number }>(sql`select
      (select count(*)::int from inventions where owner_id = ${uid}) total,
      (select count(*)::int from inventions where owner_id = ${uid} and status = 'published') published,
      (select count(*)::int from inventions where owner_id = ${uid} and status = 'pending') pending,
      (select coalesce(sum(views), 0)::int from inventions where owner_id = ${uid}) views,
      (select count(*)::int from invention_views v join inventions i on i.id = v.invention_id where i.owner_id = ${uid} and v.created_at > now() - interval '30 days') views30,
      (select count(*)::int from favorites f join inventions i on i.id = f.invention_id where i.owner_id = ${uid}) favs,
      (select count(*)::int from interests n join inventions i on i.id = n.invention_id where i.owner_id = ${uid}) interests,
      (select count(*)::int from proposals where to_user_id = ${uid} and status in ('submitted','in_review')) open_proposals,
      (select count(*)::int from favorites where user_id = ${uid}) my_favs,
      (select count(*)::int from proposals where from_user_id = ${uid}) sent_proposals,
      (select count(*)::int from interests where from_user_id = ${uid}) sent_interests`).then((r) => r.rows),
    unreadCount(uid), unreadMessagesCount(uid),
    db.select().from(profiles).where(eq(profiles.userId, uid)).limit(1),
    user.role === "inventor" ? getActiveMembership(uid) : null,
    getSettings(),
  ]);
  const incomplete = !profile?.country || !profile?.bio;
  void locale;
  return (
    <>
      <PageHeader title={`${t("dash.welcome")}, ${user.name}`} subtitle={t.d("role", user.role)} actions={user.role === "inventor" ? <Link href="/dashboard/inventions/new" className="btn-accent btn-sm">{t("dash.newInvention")}</Link> : <Link href="/inventions" className="btn-accent btn-sm">{t("nav.discover")}</Link>} />
      <div className="space-y-6">
        {incomplete && <Alert tone="warn">{t("dash.complete")} <Link href="/dashboard/profile" className="underline">{t("dash.profile")}</Link></Alert>}
        {user.role === "inventor" && settings.inventor_membership_required_to_publish && !membership && (
          <Alert tone="warn">{t("mem.ruleRequired")} <Link href="/dashboard/membership" className="underline">{t("dash.membership")}</Link></Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard label={t("dash.unreadMessages")} value={msgs} icon={<MessagesSquare className="size-6" />} tone="leaf" />
          <StatCard label={t("dash.unreadNotifs")} value={notifs} icon={<Bell className="size-6" />} />
          {user.role === "inventor" ? (
            <>
              <StatCard label={t("dash.inventions")} value={`${s.published} / ${s.total}`} icon={<Lightbulb className="size-6" />} />
              <StatCard label={t("dash.pendingInventions")} value={s.pending} icon={<Hourglass className="size-6" />} tone="gold" />
              <StatCard label={t("dash.stats.views")} value={s.views} icon={<Eye className="size-6" />} />
              <StatCard label={t("dash.stats.last30")} value={s.views30} icon={<Eye className="size-6" />} tone="leaf" />
              <StatCard label={t("dash.stats.favorites")} value={s.favs} icon={<Heart className="size-6" />} />
              <StatCard label={t("dash.stats.interests")} value={s.interests} icon={<Handshake className="size-6" />} tone="leaf" />
              <StatCard label={t("dash.stats.proposals")} value={s.open_proposals} icon={<ScrollText className="size-6" />} tone="gold" />
            </>
          ) : (
            <>
              <StatCard label={t("dash.favorites")} value={s.my_favs} icon={<Heart className="size-6" />} />
              <StatCard label={t("dash.interests")} value={s.sent_interests} icon={<Handshake className="size-6" />} tone="leaf" />
              <StatCard label={t("dash.proposals")} value={s.sent_proposals} icon={<ScrollText className="size-6" />} tone="gold" />
            </>
          )}
        </div>
      </div>
    </>
  );
}
