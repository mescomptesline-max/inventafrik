import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/ApiForm";
import { getSessionUser, homeFor } from "@/lib/auth";
import { SELF_REGISTER_ROLES } from "@/lib/constants";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const sp = await searchParams;
  const { t, locale } = await getT();
  const user = await getSessionUser();
  if (user) redirect(homeFor(user.role));
  const role = (SELF_REGISTER_ROLES as readonly string[]).includes(sp.role ?? "") ? sp.role! : "inventor";
  return (
    <div className="container-x grid max-w-lg py-12 sm:py-16">
      <div className="card space-y-6 p-6 sm:p-8">
        <div>
          <h1 className="text-2xl">{t("auth.registerTitle")}</h1>
          <p className="mt-1 text-sm text-muted">{t("auth.registerSubtitle")}</p>
        </div>
        <ApiForm action="/api/auth/register" submitLabel={t("auth.submitRegister")} submitVariant="accent" redirectTo="response" refresh={false} extra={{ locale }} fields={[
          { name: "role", label: t("auth.accountType"), type: "select", required: true, defaultValue: role, options: SELF_REGISTER_ROLES.map((r) => ({ value: r, label: t(`auth.role.${r}`) })) },
          { name: "name", label: t("auth.fullName"), required: true, maxLength: 120, autoComplete: "name" },
          { name: "email", label: t("common.email"), type: "email", required: true, autoComplete: "email" },
          { name: "password", label: t("common.password"), type: "password", required: true, minLength: 12, hint: "12 caractères minimum, avec lettres et chiffres.", autoComplete: "new-password" },
          { name: "acceptTerms", label: t("auth.accept"), type: "checkbox", required: true },
        ]} />
        <p className="text-center text-sm text-muted">{t("auth.hasAccount")} <Link href="/login" className="font-bold text-leaf-700 hover:underline">{t("nav.login")}</Link></p>
        <p className="text-center text-xs text-muted"><Link href="/terms" className="underline">{t("footer.terms")}</Link> · <Link href="/privacy" className="underline">{t("footer.privacy")}</Link></p>
      </div>
    </div>
  );
}
