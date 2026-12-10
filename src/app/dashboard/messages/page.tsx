import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { listConversations } from "@/lib/messaging";
import { fmtDate, initials } from "@/lib/services";

export const dynamic = "force-dynamic";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser(["inventor", "investor", "partner"]);
  const { q } = await searchParams;
  const { t, locale } = await getT();
  const list = await listConversations(user.id, q);
  return (
    <>
      <PageHeader title={t("msg.title")} />
      <form method="get" className="mb-6 flex max-w-lg gap-2">
        <input name="q" defaultValue={q} className="input" placeholder={t("msg.search")} aria-label={t("msg.search")} />
        <button className="btn-primary">{t("common.search")}</button>
      </form>
      {list.length ? (
        <ul className="card divide-y divide-line overflow-hidden">
          {list.map((c) => (
            <li key={c.id}>
              <Link href={`/dashboard/messages/${c.id}`} className={`flex items-center gap-4 px-5 py-4 transition hover:bg-brand-50 ${c.unread ? "bg-leaf-50/50" : ""}`}>
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{initials(c.otherName)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-3">
                    <span className={`truncate text-sm ${c.unread ? "font-extrabold" : "font-bold"} text-brand`}>{c.otherName}</span>
                    <time className="shrink-0 text-xs text-muted">{fmtDate(c.lastMessageAt, locale)}</time>
                  </span>
                  {c.inventionTitle && <span className="block truncate text-xs font-semibold text-leaf-700">{t("msg.about")} {c.inventionTitle}</span>}
                  <span className="block truncate text-sm text-ink/70">{c.lastBody || `📎 ${t("msg.attachment")}`}</span>
                </span>
                {c.unread > 0 && <span className="grid min-w-6 place-items-center rounded-full bg-leaf px-2 py-0.5 text-xs font-bold text-white">{c.unread}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : <EmptyState title={t("msg.empty")} text={t("msg.emptyHint")} />}
    </>
  );
}
