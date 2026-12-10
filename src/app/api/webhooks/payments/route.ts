import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { memberships, paymentEvents, payments, users } from "@/db/schema";
import { ApiError, json, publicRoute } from "@/lib/api";
import { verifySignature } from "@/lib/payments";
import { audit, getSettings, notify } from "@/lib/services";

export const dynamic = "force-dynamic";

const eventSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.enum(["payment.succeeded", "payment.failed"]),
  reference: z.string().min(1).max(200),
  userId: z.string().uuid(),
  amountUsd: z.number().nonnegative().max(1_000_000),
  reason: z.string().max(300).optional(),
});

/**
 * Provider-agnostic webhook endpoint: HMAC-SHA256 signature over the raw body (header x-inventafrik-signature),
 * idempotent processing (unique provider+event id), no CSRF/cookie involved. Disabled (503) until PAYMENT_WEBHOOK_SECRET is set.
 */
export const POST = publicRoute(async ({ req, ip }) => {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) throw new ApiError(503, "not_configured");
  const raw = await req.text();
  if (raw.length > 100_000) throw new ApiError(413, "too_large");
  if (!verifySignature(raw, req.headers.get("x-inventafrik-signature"), secret)) {
    await audit({ action: "payment.webhook_bad_signature", ip });
    throw new ApiError(401, "unauthorized");
  }
  let ev: z.infer<typeof eventSchema>;
  try { ev = eventSchema.parse(JSON.parse(raw)); } catch { throw new ApiError(400, "bad_request"); }
  const provider = process.env.PAYMENT_PROVIDER ?? "unconfigured";

  const outcome = await db.transaction(async (tx) => {
    const inserted = await tx.insert(paymentEvents).values({ provider, eventId: ev.id, type: ev.type, payload: JSON.parse(raw) }).onConflictDoNothing().returning({ id: paymentEvents.id });
    if (!inserted.length) return "duplicate" as const; // already processed → idempotent no-op

    const [user] = await tx.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, ev.userId)).limit(1);
    if (!user || user.role !== "inventor") return "ignored" as const;
    const fee = (await getSettings()).membership_fee_usd;

    if (ev.type === "payment.failed" || ev.amountUsd < fee) {
      await tx.insert(payments).values({
        userId: user.id, amountUsd: String(ev.amountUsd), status: "failed", provider, providerReference: ev.reference,
        failureReason: ev.type === "payment.failed" ? ev.reason ?? "failed" : "amount_mismatch",
      }).onConflictDoNothing();
      return "failed" as const;
    }
    // Extend from the current expiry when renewing early, otherwise from now.
    const [current] = await tx.select().from(memberships).where(and(eq(memberships.userId, user.id), eq(memberships.status, "active"), sql`${memberships.expiresAt} > now()`)).limit(1);
    const start = current?.expiresAt ?? new Date();
    const expires = new Date(start); expires.setFullYear(expires.getFullYear() + 1);
    let membershipId = current?.id;
    if (current) await tx.update(memberships).set({ expiresAt: expires, expiryNotifiedAt: null }).where(eq(memberships.id, current.id));
    else {
      const [m] = await tx.insert(memberships).values({ userId: user.id, status: "active", source: "payment", startsAt: new Date(), expiresAt: expires }).returning({ id: memberships.id });
      membershipId = m.id;
    }
    await tx.insert(payments).values({ userId: user.id, membershipId, amountUsd: String(ev.amountUsd), status: "succeeded", provider, providerReference: ev.reference }).onConflictDoNothing();
    return { activated: expires } as const;
  });

  if (typeof outcome === "object") await notify(ev.userId, "membership_activated", { date: outcome.activated.toISOString().slice(0, 10) }, "/dashboard/membership");
  if (outcome === "failed") await notify(ev.userId, "payment_failed", {}, "/dashboard/membership");
  await audit({ action: "payment.webhook", targetType: "payment", targetId: ev.reference, meta: { type: ev.type, outcome: typeof outcome === "object" ? "activated" : outcome }, ip });
  return json({ ok: true, outcome: typeof outcome === "object" ? "activated" : outcome });
}, { csrf: false });
