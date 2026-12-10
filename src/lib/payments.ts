import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Payment architecture (NO real provider is wired, NO transaction is ever simulated).
 *
 * - A concrete provider (Stripe, Paystack, Flutterwave, CinetPay…) implements `PaymentProvider` and is added to `providers`.
 *   Until then, /api/membership/checkout answers 501 "not_configured".
 * - Webhooks arrive on /api/webhooks/payments. The request signature is verified (HMAC-SHA256 over the RAW body,
 *   constant-time comparison) and each event is processed exactly once (unique (provider, event_id)).
 * - A provider adapter must translate its native webhook into the normalised `PaymentEvent` below.
 */
export type PaymentEvent = {
  id: string;
  type: "payment.succeeded" | "payment.failed";
  reference: string;
  userId: string;
  amountUsd: number;
  reason?: string;
};

export interface PaymentProvider {
  name: string;
  createCheckout(input: { userId: string; email: string; amountUsd: number; membershipId: string }): Promise<{ url: string; reference: string }>;
}

export const providers: Record<string, PaymentProvider> = {}; // ← register real providers here after validation

export function getProvider(): PaymentProvider | null {
  const name = process.env.PAYMENT_PROVIDER;
  return name ? providers[name] ?? null : null;
}

export function signPayload(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = Buffer.from(signPayload(rawBody, secret), "hex");
  let given: Buffer;
  try { given = Buffer.from(signature.trim(), "hex"); } catch { return false; }
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
