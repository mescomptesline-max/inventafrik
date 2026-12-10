import { Directory } from "@/components/Directory";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const sp = await searchParams;
  return <Directory role="investor" page={Number(sp.page ?? 1)} q={sp.q} />;
}
