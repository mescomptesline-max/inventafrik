import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { memberships } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { getProvider } from "@/lib/payments";
import { audit, getActiveMembership, getSettings, paymentsConfigured } from "@/lib/services";

export const dynamic = "force-dynamic";

// POST = start checkout. Answers 501 until a payment provider adapter is registered AND configured. Never simulates a payment.
export const POST = authRoute(["inventor"], async ({ user, ip }) => {
  const provider = getProvider();
  if (!provider || !paymentsConfigured()) throw new ApiError(501, "not_configured");
  const settings = await getSettings();
  const [m] = await db.insert(memberships).values({ userId: user.id, status: "pending" }).returning({ id: memberships.id });
  const session = await provider.createCheckout({ userId: user.id, email: user.email, amountUsd: settings.membership_fee_usd, membershipId: m.id });
  await audit({ actorId: user.id, action: "membership.checkout_started", targetType: "membership", targetId: m.id, ip });
  return { ok: true, url: session.url };
});

// PATCH = automatic renewal. Requires an operational provider + explicit consent.
export const PATCH = authRoute(["inventor"], async ({ req, user, ip }) => {
  const { autoRenew, consent } = await readJson(req, z.object({ autoRenew: z.boolean(), consent: z.boolean().optional() }));
  if (autoRenew) {
    if (!getProvider() || !paymentsConfigured()) throw new ApiError(501, "not_configured");
    if (!consent) throw new ApiError(400, "validation", { consent: "invalid_field" });
  }
  const active = await getActiveMembership(user.id);
  if (!active) throw new ApiError(404, "not_found");
  await db.update(memberships).set({ autoRenew, autoRenewConsentAt: autoRenew ? sql`now()` : null }).where(and(eq(memberships.id, active.id), eq(memberships.userId, user.id)));
  await audit({ actorId: user.id, action: "membership.auto_renew", targetType: "membership", targetId: active.id, meta: { autoRenew }, ip });
  return { ok: true };
});
