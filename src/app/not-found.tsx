import Link from "next/link";
import { getT } from "@/lib/i18n";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <main className="grid min-h-screen place-items-center px-6 text-center">
      <div className="max-w-md space-y-4">
        <p className="text-7xl font-extrabold text-brand/15">404</p>
        <h1 className="text-3xl">{t("errors.notFoundTitle")}</h1>
        <p className="text-sm text-muted">{t("errors.notFoundText")}</p>
        <Link href="/" className="btn-primary">{t("errors.backHome")}</Link>
      </div>
    </main>
  );
}
