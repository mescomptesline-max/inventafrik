import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { favorites } from "@/db/schema";
import { EmptyState, PageHeader } from "@/components/ui";
import { InventionCard } from "@/components/InventionCard";
import { searchLocalized } from "@/lib/catalog";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function Favorites() {
  const user = await requireUser(["inventor", "investor", "partner"]);
  const { t, locale } = await getT();
  const favs = await db.select({ id: favorites.inventionId }).from(favorites).where(eq(favorites.userId, user.id)).orderBy(desc(favorites.createdAt));
  const all = favs.length ? (await searchLocalized({ ids: favs.map((f) => f.id) }, locale, 100)).items : [];
  const set = new Map(all.map((i) => [i.id, i]));
  const items = favs.map((f) => set.get(f.id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  return (
    <>
      <PageHeader title={t("dash.favorites")} />
      {items.length ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">{items.map((i) => <InventionCard key={i.id} item={i} t={t} locale={locale} />)}</div>
      ) : <EmptyState title={t("dash.noFavorites")} action={<Link href="/inventions" className="btn-accent btn-sm">{t("nav.discover")}</Link>} />}
    </>
  );
}
