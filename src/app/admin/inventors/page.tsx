import { UsersView, type UsersSearch } from "@/components/admin/UsersView";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<UsersSearch> }) {
  const me = await requireUser(["admin"]);
  const { t } = await getT();
  return <UsersView sp={await searchParams} fixedRole="inventor" path="/admin/inventors" title={t("adm.inventors")} currentUserId={me.id} />;
}
