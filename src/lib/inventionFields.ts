import type { Field } from "@/components/ApiForm";
import { STAGES, countryOptions } from "@/lib/constants";
import type { TFn } from "@/lib/i18n/core";
import type { inventions } from "@/db/schema";

type Inv = Partial<typeof inventions.$inferSelect>;

export function inventionFields(t: TFn, locale: string, domains: { id: string; name: string }[], d: Inv = {}): Field[] {
  return [
    { name: "title", label: t("form.inventionTitle"), required: true, defaultValue: d.title, maxLength: 140, wide: true },
    { name: "summary", label: t("form.summary"), hint: t("form.summaryHint"), type: "textarea", required: true, rows: 3, defaultValue: d.summary, maxLength: 500, wide: true },
    { name: "domainId", label: t("common.domain"), type: "select", defaultValue: d.domainId ?? "", options: domains.map((x) => ({ value: x.id, label: x.name })) },
    { name: "stage", label: t("common.stage"), type: "select", required: true, defaultValue: d.stage ?? "concept", options: STAGES.map((s) => ({ value: s, label: t.d("stage", s) })) },
    { name: "country", label: t("catalog.originCountry"), type: "select", required: true, defaultValue: d.country, options: countryOptions(locale, true) },
    { name: "city", label: t("common.city"), defaultValue: d.city, maxLength: 120 },
    { name: "description", label: t("inv.description"), type: "textarea", rows: 7, defaultValue: d.description, wide: true, maxLength: 20000 },
    { name: "problem", label: t("inv.problem"), type: "textarea", rows: 4, defaultValue: d.problem, wide: true },
    { name: "solution", label: t("inv.solution"), type: "textarea", rows: 4, defaultValue: d.solution, wide: true },
    { name: "technicalSpecs", label: t("inv.specs"), type: "textarea", rows: 4, defaultValue: d.technicalSpecs, wide: true },
    { name: "applicationField", label: t("inv.field"), defaultValue: d.applicationField, maxLength: 200 },
    { name: "keywords", label: t("form.keywords"), defaultValue: d.keywords, maxLength: 300 },
    { name: "needsFinancing", label: t("need.financing"), type: "checkbox", defaultValue: d.needsFinancing },
    { name: "financingAmountUsd", label: t("form.financingAmount"), type: "number", defaultValue: d.financingAmountUsd },
    { name: "needsPartnership", label: t("need.partnership"), type: "checkbox", defaultValue: d.needsPartnership },
    { name: "needsLicense", label: t("need.license"), type: "checkbox", defaultValue: d.needsLicense },
    { name: "needsManufacturer", label: t("need.manufacturer"), type: "checkbox", defaultValue: d.needsManufacturer },
    { name: "needsDistributor", label: t("need.distributor"), type: "checkbox", defaultValue: d.needsDistributor },
    { name: "needsResearch", label: t("need.research"), type: "checkbox", defaultValue: d.needsResearch },
    { name: "needsDetails", label: t("form.needsDetails"), type: "textarea", rows: 3, defaultValue: d.needsDetails, wide: true },
    { name: "licenseTerms", label: t("form.licenseTerms"), type: "textarea", rows: 3, defaultValue: d.licenseTerms, wide: true },
    { name: "ipDeclaration", label: t("form.ipDeclaration"), type: "textarea", rows: 3, defaultValue: d.ipDeclaration, wide: true },
  ];
}
