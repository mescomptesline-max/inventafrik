import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ActionButton } from "@/components/ActionButton";
import { ApiForm } from "@/components/ApiForm";
import { InlineSelect } from "@/components/InlineSelect";
import { DataTable, EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/ui";
import { ROLES, USER_STATUSES } from "@/lib/constants";
import { getT } from "@/lib/i18n";
import { escapeLike, fmtDate } from "@/lib/services";

export type UsersSearch = { q?: string; status?: string; role?: string; page?: string };

export async function UsersView({ sp, fixedRole, path, title, currentUserId }: { sp: UsersSearch; fixedRole?: string; path: string; title: string; currentUserId: string }) {
  const { t, locale } = await getT();
  const role = fixedRole ?? sp.role;
  const conds = [];
  if (role && (ROLES as readonly string[]).includes(role)) conds.push(eq(users.role, role as (typeof ROLES)[number]));
  if (sp.status && (USER_STATUSES as readonly string[]).includes(sp.status)) conds.push(eq(users.status, sp.status as (typeof USER_STATUSES)[number]));
  if (sp.q) { const p = `%${escapeLike(sp.q.slice(0, 80))}%`; conds.push(or(ilike(users.name, p), ilike(users.email, p))!); }
  const where = conds.length ? and(...conds) : undefined;
  const size = 20;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(where);
  const pages = Math.max(1, Math.ceil(n / size));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), pages);
  const rows = await db.select({
    id: users.id, name: users.name, email: users.email, role: users.role, status: users.status, createdAt: users.createdAt, lastLoginAt: users.lastLoginAt, isDemo: users.isDemo,
  }).from(users).where(where).orderBy(desc(users.createdAt)).limit(size).offset((page - 1) * size);

  return (
    <>
      <PageHeader title={title} subtitle={`${n} ${t("common.results")}`} />
      <form method="get" className="mb-6 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} className="input max-w-xs" placeholder={t("adm.search.users")} aria-label={t("adm.search.users")} />
        {!fixedRole && (
          <select name="role" defaultValue={sp.role ?? ""} className="input max-w-44" aria-label={t("common.role")}>
            <option value="">{t("common.role")}: {t("common.all")}</option>
            {ROLES.map((r) => <option key={r} value={r}>{t.d("role", r)}</option>)}
          </select>
        )}
        <select name="status" defaultValue={sp.status ?? ""} className="input max-w-44" aria-label={t("common.status")}>
          <option value="">{t("common.status")}: {t("common.all")}</option>
          {USER_STATUSES.map((s) => <option key={s} value={s}>{t.d("ustatus", s)}</option>)}
        </select>
        <button className="btn-primary">{t("common.filter")}</button>
      </form>
      <DataTable rows={rows} empty={<EmptyState title={t("common.noResults")} />} columns={[
        { header: t("common.name"), cell: (u) => <div><p className="font-bold text-brand">{u.name} {u.isDemo && <span className="badge-gold">{t("common.demo")}</span>}</p><p className="text-xs text-muted">{u.email}</p></div> },
        { header: t("common.role"), cell: (u) => u.id === currentUserId ? <span className="badge">{t.d("role", u.role)}</span> : (
          <InlineSelect url={`/api/admin/users/${u.id}`} name="role" extra={{ action: "set_role" }} value={u.role} confirm={t("adm.confirmRole")} ariaLabel={t("adm.setRole")} options={ROLES.map((r) => ({ value: r, label: t.d("role", r) }))} />
        ) },
        { header: t("common.status"), cell: (u) => <StatusBadge status={u.status} label={t.d("ustatus", u.status)} /> },
        { header: t("common.created"), cell: (u) => fmtDate(u.createdAt, locale) },
        { header: t("adm.lastLogin"), cell: (u) => fmtDate(u.lastLoginAt, locale) },
        { header: t("common.actions"), cell: (u) => u.id === currentUserId ? <span className="text-xs text-muted">{t("adm.cannotSelf")}</span> : (
          <div className="flex flex-wrap gap-2">
            {u.status === "active" && <ActionButton url={`/api/admin/users/${u.id}`} method="PATCH" body={{ action: "suspend" }} label={t("adm.suspend")} variant="danger" confirm={t("adm.confirmSuspend")} />}
            {u.status === "suspended" && <ActionButton url={`/api/admin/users/${u.id}`} method="PATCH" body={{ action: "reactivate" }} label={t("adm.reactivate")} confirm={t("adm.confirmReactivate")} />}
            {u.status === "pending" && <ActionButton url={`/api/admin/users/${u.id}`} method="PATCH" body={{ action: "activate" }} label={t("adm.activate")} variant="accent" confirm={t("adm.confirmActivate")} />}
            <details className="w-56">
              <summary className="btn-ghost btn-sm cursor-pointer">{t("notif.admin_notice").split(":")[0]}</summary>
              <div className="mt-2"><ApiForm action={`/api/admin/users/${u.id}`} method="PATCH" extra={{ action: "notice" }} submitLabel={t("common.send")} resetOnSuccess fields={[{ name: "text", label: t("common.message"), required: true, maxLength: 500 }]} /></div>
            </details>
          </div>
        ) },
      ]} />
      <Pagination page={page} pages={pages} path={path} params={{ q: sp.q, status: sp.status, role: sp.role }} labels={{ prev: t("common.previous"), next: t("common.next"), page: t("common.page"), of: t("common.of") }} />
    </>
  );
}
