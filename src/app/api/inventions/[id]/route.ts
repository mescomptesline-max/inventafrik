import { eq } from "drizzle-orm";
import { db } from "@/db";
import { inventionDocuments, inventionMedia, inventions } from "@/db/schema";
import { ApiError, authRoute, readJson } from "@/lib/api";
import { regionOf } from "@/lib/constants";
import { ownedInvention } from "@/lib/guards";
import { audit, getSettings } from "@/lib/services";
import { storage } from "@/lib/storage";
import { inventionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = authRoute(["inventor"], async ({ user, params }) => ({ invention: await ownedInvention(params.id, user.id) }));

export const PUT = authRoute(["inventor"], async ({ req, user, params, ip }) => {
  const inv = await ownedInvention(params.id, user.id);
  const d = await readJson(req, inventionSchema);
  const settings = await getSettings();
  const status = inv.status === "published" && settings.moderate_edits ? "pending" : inv.status;
  await db.update(inventions).set({
    ...d, region: regionOf(d.country), status, updatedAt: new Date(),
    financingAmountUsd: d.needsFinancing ? d.financingAmountUsd : null,
  }).where(eq(inventions.id, inv.id));
  await audit({ actorId: user.id, action: "invention.update", targetType: "invention", targetId: inv.id, meta: { status }, ip });
  return { ok: true, status };
});

// Only drafts / rejected / archived inventions can be permanently deleted by their owner.
export const DELETE = authRoute(["inventor"], async ({ user, params, ip }) => {
  const inv = await ownedInvention(params.id, user.id);
  if (!["draft", "rejected", "archived"].includes(inv.status)) throw new ApiError(409, "invalid_state");
  const media = await db.select().from(inventionMedia).where(eq(inventionMedia.inventionId, inv.id));
  const docs = await db.select().from(inventionDocuments).where(eq(inventionDocuments.inventionId, inv.id));
  await db.delete(inventions).where(eq(inventions.id, inv.id));
  await Promise.all([
    ...media.filter((m) => m.storageKey).map((m) => storage().delete("public", m.storageKey!).catch(() => undefined)),
    ...docs.map((x) => storage().delete("private", x.storageKey).catch(() => undefined)),
  ]);
  await audit({ actorId: user.id, action: "invention.delete", targetType: "invention", targetId: inv.id, ip });
  return { ok: true };
});
