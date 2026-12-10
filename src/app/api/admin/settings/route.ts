import { z } from "zod";
import { authRoute, readJson } from "@/lib/api";
import { audit, saveSetting } from "@/lib/services";
import { boolish } from "@/lib/validation";

export const dynamic = "force-dynamic";

const schema = z.object({
  membership_fee_usd: z.coerce.number().min(0).max(100000),
  inventor_membership_required_to_publish: boolish,
  partner_requires_approval: boolish,
  moderate_edits: boolish,
  membership_expiry_warning_days: z.coerce.number().int().min(1).max(365),
  contact_email: z.union([z.literal(""), z.string().trim().email().max(254)]).default(""),
});

export const PUT = authRoute(["admin"], async ({ req, user, ip }) => {
  const d = await readJson(req, schema);
  for (const [k, v] of Object.entries(d)) await saveSetting(k as keyof typeof d, v);
  await audit({ actorId: user.id, action: "admin.settings.update", meta: d, ip });
  return { ok: true };
});
