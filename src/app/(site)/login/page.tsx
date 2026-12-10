import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/ApiForm";
import { Alert } from "@/components/ui";
import { getSessionUser, homeFor, safeNext } from "@/lib/auth";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { t } = await getT();
  const user = await getSessionUser();
  if (user) redirect(homeFor(user.role));
  const next = safeNext(sp.next);
  return (
    <div className="container-x grid max-w-md py-12 sm:py-20">
      <div className="card space-y-6 p-6 sm:p-8">
        <div>
          <h1 className="text-2xl">{t("auth.loginTitle")}</h1>
          <p className="mt-1 text-sm text-muted">{t("auth.loginSubtitle")}</p>
        </div>
        {sp.expired && <Alert tone="warn">{t("auth.expired")}</Alert>}
        {sp.out && <Alert tone="success">{t("auth.loggedOut")}</Alert>}
        {sp.registered === "1" && <Alert tone="success">{t("auth.registered")}</Alert>}
        {sp.registered === "pending" && <Alert tone="success">{t("auth.registeredPending")}</Alert>}
        <ApiForm action="/api/auth/login" submitLabel={t("auth.submitLogin")} redirectTo="response" hardRedirect refresh={false} extra={next ? { next } : undefined} fields={[
          { name: "email", label: t("common.email"), type: "email", required: true, autoComplete: "email" },
          { name: "password", label: t("common.password"), type: "password", required: true, autoComplete: "current-password" },
        ]} />
        <p className="text-center text-sm text-muted">{t("auth.noAccount")} <Link href="/register" className="font-bold text-leaf-700 hover:underline">{t("nav.join")}</Link></p>
      </div>
    </div>
  );
}
