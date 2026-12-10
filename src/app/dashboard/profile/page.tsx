import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles, users } from "@/db/schema";
import { ApiForm, type Field } from "@/components/ApiForm";
import { PageHeader } from "@/components/ui";
import { getDomains } from "@/lib/catalog";
import { INVESTOR_TYPES, PARTNER_TYPES, countryOptions } from "@/lib/constants";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { initials } from "@/lib/services";
import { publicUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireUser(["inventor", "investor", "partner"]);
  const { t, locale } = await getT();
  const [row] = await db.select({ p: profiles, name: users.name }).from(users).leftJoin(profiles, eq(profiles.userId, users.id)).where(eq(users.id, user.id)).limit(1);
  const p = row?.p;
  const domains = await getDomains(locale);
  const fields: Field[] = [
    { name: "name", label: t("auth.fullName"), required: true, defaultValue: row?.name, maxLength: 120 },
    { name: "organization", label: t("common.organization"), defaultValue: p?.organization, maxLength: 160 },
    { name: "headline", label: t("prof.headline"), defaultValue: p?.headline, maxLength: 160, wide: true },
    { name: "country", label: t("common.country"), type: "select", defaultValue: p?.country ?? "", options: countryOptions(locale) },
    { name: "city", label: t("common.city"), defaultValue: p?.city, maxLength: 120 },
    { name: "website", label: t("common.website"), type: "url", defaultValue: p?.website, placeholder: "https://", wide: true },
    { name: "bio", label: t("common.bio"), type: "textarea", defaultValue: p?.bio, rows: 5, wide: true, maxLength: 3000 },
    { name: "experience", label: t("prof.experience"), type: "textarea", defaultValue: p?.experience, rows: 4, wide: true, maxLength: 3000 },
  ];
  if (user.role === "investor") {
    fields.push(
      { name: "investorType", label: t("prof.investorType"), type: "select", defaultValue: p?.investorType ?? "", options: INVESTOR_TYPES.map((v) => ({ value: v, label: t.d("investor", v) })) },
      { name: "investMinUsd", label: t("prof.minAmount"), type: "number", defaultValue: p?.investMinUsd },
      { name: "investMaxUsd", label: t("prof.maxAmount"), type: "number", defaultValue: p?.investMaxUsd },
      { name: "targetCountries", label: t("prof.targetCountries"), defaultValue: (p?.targetCountries ?? []).join(", ") },
      { name: "sectors", label: t("prof.sectors"), type: "checkboxes", wide: true, defaultValue: p?.sectors ?? [], options: domains.map((d) => ({ value: d.slug, label: d.name })) },
    );
  }
  if (user.role === "partner") {
    fields.push(
      { name: "partnerType", label: t("prof.partnerType"), type: "select", defaultValue: p?.partnerType ?? "", options: PARTNER_TYPES.map((v) => ({ value: v, label: t.d("partner", v) })) },
      { name: "services", label: t("prof.services"), type: "textarea", defaultValue: p?.services, rows: 4, wide: true },
      { name: "capabilities", label: t("prof.capabilities"), type: "textarea", defaultValue: p?.capabilities, rows: 4, wide: true },
    );
  }
  fields.push(
    { name: "publicProfile", label: t("prof.public"), hint: t("prof.publicHint"), type: "checkbox", defaultValue: p?.publicProfile, wide: true },
    { name: "showName", label: t("prof.showName"), hint: t("prof.showNameHint"), type: "checkbox", defaultValue: p?.showName, wide: true },
  );
  const avatar = publicUrl(p?.avatarKey);
  return (
    <>
      <PageHeader title={t("prof.title")} subtitle={user.email} />
      <div className="space-y-6">
        <section className="card flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className="size-20 rounded-2xl object-cover" />
          ) : <span className="grid size-20 place-items-center rounded-2xl bg-brand text-2xl font-bold text-white">{initials(user.name)}</span>}
          <div className="flex-1">
            <ApiForm action="/api/profile/avatar" submitLabel={t("common.upload")} successMessage={t("common.saved")} fields={[{ name: "file", label: t("prof.avatar"), type: "file", accept: "image/jpeg,image/png,image/webp", required: true, hint: "JPEG, PNG, WebP — 5 MB" }]} />
          </div>
        </section>
        <section className="card p-6">
          <ApiForm action="/api/profile" method="PUT" columns={2} submitLabel={t("common.save")} fields={fields} />
        </section>
        <section className="card p-6">
          <h2 className="mb-4 text-lg">{t("prof.security")}</h2>
          <ApiForm action="/api/auth/password" columns={2} submitLabel={t("auth.changePassword")} resetOnSuccess fields={[
            { name: "currentPassword", label: t("auth.currentPassword"), type: "password", required: true, autoComplete: "current-password" },
            { name: "newPassword", label: t("auth.newPassword"), type: "password", required: true, hint: t("auth.passwordHint"), autoComplete: "new-password" },
          ]} />
        </section>
      </div>
    </>
  );
}
