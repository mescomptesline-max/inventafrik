// Domain constants shared by schema, validation, API and UI.
// Stored as TEXT columns (portable to SQLite/D1) and validated by CHECK constraints + zod.

export const ROLES = ["inventor", "investor", "partner", "admin"] as const;
export type Role = (typeof ROLES)[number];
export const SELF_REGISTER_ROLES = ["inventor", "investor", "partner"] as const;

export const USER_STATUSES = ["active", "pending", "suspended"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const STAGES = ["concept", "prototype", "tested", "market_ready", "commercialized"] as const;
export type Stage = (typeof STAGES)[number];

export const INVENTION_STATUSES = ["draft", "pending", "published", "rejected", "archived"] as const;
export type InventionStatus = (typeof INVENTION_STATUSES)[number];

export const PROPOSAL_TYPES = ["investment", "partnership", "license", "manufacturing", "distribution", "research", "other"] as const;
export type ProposalType = (typeof PROPOSAL_TYPES)[number];

export const PROPOSAL_STATUSES = ["submitted", "in_review", "accepted", "rejected", "withdrawn"] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const VERIFICATION_TYPES = ["identity", "organization", "invention", "intellectual_property"] as const;
export type VerificationType = (typeof VERIFICATION_TYPES)[number];

export const VERIFICATION_STATUSES = ["pending", "in_review", "info_requested", "approved", "rejected"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const PARTNER_TYPES = [
  "industrial", "manufacturer", "distributor", "laboratory", "university",
  "research_center", "funding_body", "consulting", "institution", "international_org",
] as const;
export const INVESTOR_TYPES = ["business_angel", "venture_capital", "corporate", "family_office", "development_finance", "foundation", "individual"] as const;

export const NEEDS = ["financing", "partnership", "license", "manufacturer", "distributor", "research"] as const;
export type Need = (typeof NEEDS)[number];

export const MEMBERSHIP_STATUSES = ["pending", "active", "expired", "cancelled"] as const;
export const PAYMENT_STATUSES = ["pending", "succeeded", "failed", "refunded"] as const;
export const REPORT_STATUSES = ["open", "reviewing", "resolved", "dismissed"] as const;
export const REPORT_TARGETS = ["invention", "user", "message"] as const;
export const CONTENT_KINDS = ["page", "news", "opportunity"] as const;

export const NOTIFICATION_TYPES = [
  "interest_received", "proposal_received", "message_received", "proposal_accepted", "proposal_rejected",
  "proposal_in_review", "profile_verified", "verification_update", "invention_published", "invention_rejected",
  "membership_expiring", "payment_failed", "membership_activated", "admin_notice",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const LOCALES = ["fr", "en"] as const; // add new locales here + a dictionary in src/lib/i18n/
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";

// Upload limits
export const IMAGE_MIME = ["image/jpeg", "image/png", "image/webp"] as const;
export const DOC_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export const ATTACH_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_DOC_BYTES = 10 * 1024 * 1024;

// Countries: African countries with their region (ISO 3166-1 alpha-2) + a reference list of other countries.
export const AFRICA_REGIONS = ["north", "west", "central", "east", "southern"] as const;
export type AfricaRegion = (typeof AFRICA_REGIONS)[number];

const reg = (r: AfricaRegion, codes: string) => codes.split(" ").map((c) => [c, r] as const);
export const AFRICAN_COUNTRIES: Record<string, AfricaRegion> = Object.fromEntries([
  ...reg("north", "DZ EG LY MA SD TN EH"),
  ...reg("west", "BJ BF CV CI GM GH GN GW LR ML MR NE NG SN SL TG"),
  ...reg("central", "AO CM CF TD CG CD GQ GA ST"),
  ...reg("east", "BI KM DJ ER ET KE MG MW MU MZ RW SC SO SS TZ UG ZM ZW"),
  ...reg("southern", "BW SZ LS NA ZA"),
]);
export const OTHER_COUNTRIES =
  "AR AU AT BE BR CA CH CL CN CO DE DK ES FI FR GB GR IE IL IN IT JP KR LU MX NL NO NZ PL PT QA RU SA SE SG TR AE US".split(" ");
export const ALL_COUNTRY_CODES = [...Object.keys(AFRICAN_COUNTRIES), ...OTHER_COUNTRIES];

export function regionOf(country: string | null | undefined): AfricaRegion | null {
  return country ? AFRICAN_COUNTRIES[country] ?? null : null;
}

export function countryName(code: string | null | undefined, locale: string): string {
  if (!code) return "";
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function countryOptions(locale: string, africanOnly = false) {
  const codes = africanOnly ? Object.keys(AFRICAN_COUNTRIES) : ALL_COUNTRY_CODES;
  return codes
    .map((c) => ({ value: c, label: countryName(c, locale) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}

// Settings defaults (configurable by admins; nothing hard-coded about business access rules).
export const SETTING_DEFAULTS = {
  membership_fee_usd: 50,
  inventor_membership_required_to_publish: false,
  partner_requires_approval: true,
  moderate_edits: true,
  membership_expiry_warning_days: 30,
  contact_email: "",
} as const;
export type SettingKey = keyof typeof SETTING_DEFAULTS;
