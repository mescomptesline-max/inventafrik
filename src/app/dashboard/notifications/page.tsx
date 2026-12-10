import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requireUser(["inventor", "investor", "partner"]);
  const { t, locale } = await getT();
  const rows = await db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(100);
  const unread = rows.filter((r) => !r.readAt).length;
  return (
    <>
      <PageHeader title={t("notif.title")} actions={unread > 0 ? <ActionButton url="/api/notifications" body={{}} label={t("common.markAllRead")} /> : undefined} />
      {rows.length ? (
        <ul className="card divide-y divide-line overflow-hidden">
          {rows.map((n) => (
            <li key={n.id} className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${n.readAt ? "" : "bg-leaf-50/60"}`}>
              <div className="min-w-0">
                <p className={`text-sm ${n.readAt ? "text-ink/75" : "font-bold text-brand"}`}>{t.d("notif", n.type, n.params)}</p>
                <p className="mt-0.5 text-xs text-muted">{fmtDate(n.createdAt, locale, true)}</p>
              </div>
              <div className="flex items-center gap-2">
                {n.link && <Link href={n.link} className="btn-outline btn-sm">{t("common.view")}</Link>}
                {!n.readAt && <ActionButton url="/api/notifications" body={{ id: n.id }} label={t("common.close")} variant="ghost" />}
              </div>
            </li>
          ))}
        </ul>
      ) : <EmptyState title={t("notif.empty")} />}
    </>
  );
}
