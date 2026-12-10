import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { inventions } from "@/db/schema";
import { authRoute, json, publicRoute, readJson } from "@/lib/api";
import { searchLocalized } from "@/lib/catalog";
import { regionOf } from "@/lib/constants";
import { audit } from "@/lib/services";
import { inventionSchema, slugify } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Public search (published inventions only, public fields only). */
export const GET = publicRoute(async ({ req, locale }) => {
  const p = req.nextUrl.searchParams;
  const res = await searchLocalized({
    q: p.get("q") ?? undefined, country: p.get("country") ?? undefined, region: p.get("region") ?? undefined,
    domain: p.get("domain") ?? undefined, stage: p.get("stage") ?? undefined, need: p.get("need") ?? undefined,
    since: p.get("since") ?? undefined, partnership: p.get("partnership") === "1", financing: p.get("financing") === "1",
    license: p.get("license") === "1", sort: (p.get("sort") as "date") ?? undefined, page: Number(p.get("page") ?? 1),
  }, locale, Math.min(Number(p.get("pageSize") ?? 12) || 12, 50));
  return { items: res.items, total: res.total, page: res.page, pages: res.pages };
});

export const POST = authRoute(["inventor"], async ({ req, user, ip }) => {
  const d = await readJson(req, inventionSchema);
  const slug = `${slugify(d.title)}-${randomBytes(3).toString("hex")}`;
  const [inv] = await db.insert(inventions).values({
    ...d, ownerId: user.id, slug, region: regionOf(d.country), status: "draft",
    financingAmountUsd: d.needsFinancing ? d.financingAmountUsd : null,
  }).returning({ id: inventions.id });
  await audit({ actorId: user.id, action: "invention.create", targetType: "invention", targetId: inv.id, ip });
  return json({ ok: true, id: inv.id }, 201);
});
