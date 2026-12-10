import { db } from "@/db";
import { contactMessages } from "@/db/schema";
import { ApiError, json, publicRoute, readJson } from "@/lib/api";
import { hit } from "@/lib/rate-limit";
import { contactSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const POST = publicRoute(async ({ req, ip }) => {
  const rl = await hit(`contact:${ip}`, 5, 3600);
  if (!rl.allowed) throw new ApiError(429, "rate_limited", { retryAfter: String(rl.retryAfter) });
  const d = await readJson(req, contactSchema);
  await db.insert(contactMessages).values(d);
  return json({ ok: true }, 201);
});
