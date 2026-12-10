// Cross-cutting services: audit trail, notifications, settings, membership rules, formatting helpers.
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { auditLogs, memberships, notifications, settings } from "@/db/schema";
import { SETTING_DEFAULTS, type NotificationType, type SettingKey } from "@/lib/constants";

// ───────── Audit ─────────
export async function audit(e: {
  actorId?: string | null; action: string; targetType?: string; targetId?: string; meta?: Record<string, unknown>; ip?: string | null;
}) {
  try {
    await db.insert(auditLogs).values({
      actorId: e.actorId ?? null, action: e.action, targetType: e.targetType ?? null, targetId: e.targetId ?? null,
      meta: e.meta ?? {}, ip: e.ip ?? null,
    });
  } catch (err) {
    console.error("[audit] failed", err);
  }
}

// ───────── Notifications ─────────
type Dispatcher = (n: { userId: string; type: NotificationType; params: Record<string, string>; link?: string }) => Promise<void>;
const inAppDispatcher: Dispatcher = async (n) => {
  await db.insert(notifications).values({ userId: n.userId, type: n.type, params: n.params, link: n.link ?? null });
};
// Future: push an e-mail dispatcher here (queue + provider) — notifications carry type+params so templates can be translated per user locale.
const dispatchers: Dispatcher[] = [inAppDispatcher];

export async function notify(userId: string, type: NotificationType, params: Record<string, string> = {}, link?: string) {
  for (const d of dispatchers) {
    try { await d({ userId, type, params, link }); } catch (err) { console.error("[notify] failed", err); }
  }
}

export async function unreadCount(userId: string): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(notifications)
    .where(and(eq(notifications.userId, userId), sql`${notifications.readAt} is null`));
  return r?.n ?? 0;
}

// ───────── Settings (configurable business rules) ─────────
export type Settings = { -readonly [K in SettingKey]: (typeof SETTING_DEFAULTS)[K] extends boolean ? boolean : (typeof SETTING_DEFAULTS)[K] extends number ? number : string };

export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await db.select().from(settings);
  const out: Record<string, unknown> = { ...SETTING_DEFAULTS };
  for (const r of rows) if (r.key in SETTING_DEFAULTS && typeof r.value === typeof SETTING_DEFAULTS[r.key as SettingKey]) out[r.key] = r.value;
  return out as Settings;
});

export async function saveSetting(key: SettingKey, value: string | number | boolean) {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}

// ───────── Membership ─────────
export const paymentsConfigured = () => Boolean(process.env.PAYMENT_PROVIDER && process.env.PAYMENT_WEBHOOK_SECRET);

export async function getActiveMembership(userId: string) {
  const [m] = await db.select().from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.status, "active"), gt(memberships.expiresAt, sql`now()`)))
    .orderBy(desc(memberships.expiresAt)).limit(1);
  return m ?? null;
}

export async function canPublishInventions(user: { id: string; role: string }): Promise<boolean> {
  if (user.role !== "inventor") return false;
  const s = await getSettings();
  return s.inventor_membership_required_to_publish ? Boolean(await getActiveMembership(user.id)) : true;
}

// ───────── Formatting ─────────
export function fmtDate(d: Date | string | null | undefined, locale: string, withTime = false): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", ...(withTime ? { timeStyle: "short" } : {}) }).format(new Date(d));
}
export function fmtUsd(n: number | string | null | undefined, locale: string): string {
  if (n === null || n === undefined || n === "") return "—";
  return new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(n));
}
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");
export const cn = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");
