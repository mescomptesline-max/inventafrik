import { z } from "zod";
import {
  ALL_COUNTRY_CODES, INVESTOR_TYPES, PARTNER_TYPES, PROPOSAL_TYPES, SELF_REGISTER_ROLES, STAGES, VERIFICATION_TYPES, LOCALES,
} from "@/lib/constants";

// NOTE: z.unknown().transform(...).pipe(...) instead of z.preprocess(...): same runtime
// coercion, but the output type is known (preprocess typed these fields as unknown).
export const boolish = z.unknown().transform((v) => v === true || v === "true" || v === "on" || v === "1").pipe(z.boolean());
const emptyToNull = (v: unknown) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim()) : v ?? null);
export const optStr = (max: number) => z.unknown().transform(emptyToNull).pipe(z.string().max(max).nullable());
export const reqStr = (min: number, max: number) => z.string().trim().min(min).max(max);
export const optInt = z.unknown()
  .transform((v) => (v === "" || v == null ? null : Number(v)))
  .pipe(z.number().int().min(0).max(1_000_000_000_000).nullable());
export const uuid = z.string().uuid();
export const country = z.enum(ALL_COUNTRY_CODES as [string, ...string[]]);
const optCountry = z.unknown().transform(emptyToNull).pipe(country.nullable());
const list = (max: number, itemMax: number) =>
  z.unknown()
    .transform((v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : v ?? []))
    .pipe(z.array(z.string().trim().min(1).max(itemMax)).max(max));
const optUrl = z.unknown()
  .transform(emptyToNull)
  .pipe(z.string().max(300).refine((v) => /^https?:\/\/[^\s]+$/i.test(v), "url").nullable());

export const registerSchema = z.object({
  name: reqStr(2, 120),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(200),
  role: z.enum(SELF_REGISTER_ROLES), // "admin" is impossible here by construction
  locale: z.enum(LOCALES).optional(),
  acceptTerms: boolish.refine((v) => v === true),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
  next: z.string().max(300).optional().nullable(),
});

export const passwordChangeSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(12).max(200) });

export const profileSchema = z.object({
  name: reqStr(2, 120),
  organization: optStr(160),
  headline: optStr(160),
  bio: optStr(3000),
  experience: optStr(3000),
  country: optCountry,
  city: optStr(120),
  website: optUrl,
  publicProfile: boolish,
  showName: boolish,
  investorType: z.unknown().transform(emptyToNull).pipe(z.enum(INVESTOR_TYPES).nullable()),
  investMinUsd: optInt,
  investMaxUsd: optInt,
  sectors: list(30, 60),
  targetCountries: z.unknown()
    .transform((v) => (typeof v === "string" ? v.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean) : v ?? []))
    .pipe(z.array(country).max(60)),
  partnerType: z.unknown().transform(emptyToNull).pipe(z.enum(PARTNER_TYPES).nullable()),
  services: optStr(3000),
  capabilities: optStr(3000),
});

export const inventionSchema = z.object({
  title: reqStr(3, 140),
  summary: reqStr(20, 500),
  description: z.string().trim().max(20000).default(""),
  problem: z.string().trim().max(8000).default(""),
  solution: z.string().trim().max(8000).default(""),
  technicalSpecs: z.string().trim().max(8000).default(""),
  applicationField: optStr(200),
  keywords: z.string().trim().max(300).default(""),
  domainId: z.unknown().transform(emptyToNull).pipe(uuid.nullable()),
  country,
  city: optStr(120),
  stage: z.enum(STAGES),
  needsFinancing: boolish,
  financingAmountUsd: optInt,
  needsPartnership: boolish,
  needsLicense: boolish,
  needsManufacturer: boolish,
  needsDistributor: boolish,
  needsResearch: boolish,
  needsDetails: optStr(3000),
  licenseTerms: optStr(3000),
  ipDeclaration: optStr(2000),
});

export const interestSchema = z.object({ inventionId: uuid, message: optStr(1500) });
export const proposalSchema = z.object({
  inventionId: uuid,
  type: z.enum(PROPOSAL_TYPES),
  subject: reqStr(3, 160),
  description: reqStr(10, 6000),
  amountUsd: optInt,
  extra: optStr(3000),
});
export const proposalActionSchema = z.object({ action: z.enum(["accept", "reject", "review", "withdraw"]) });
export const newConversationSchema = z.object({ inventionId: uuid.optional().nullable(), userId: uuid.optional().nullable(), body: reqStr(1, 5000) });
export const reportSchema = z.object({ targetType: z.enum(["invention", "user", "message"]), targetId: z.string().min(1).max(64), reason: reqStr(3, 200), details: optStr(2000) });
export const contactSchema = z.object({
  name: reqStr(2, 120), email: z.string().trim().toLowerCase().email().max(254), subject: reqStr(3, 160), body: reqStr(10, 5000),
});
export const verificationSchema = z.object({
  type: z.enum(VERIFICATION_TYPES),
  inventionId: z.unknown().transform(emptyToNull).pipe(uuid.nullable()),
  note: optStr(2000),
});

export function zodFields(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[i.path.join(".") || "_"] = "invalid_field";
  return out;
}

export function slugify(s: string): string {
  return s
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "invention";
}

export function parseVideoUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = u.searchParams.get("v") ?? (u.pathname.startsWith("/embed/") ? u.pathname.split("/")[2] : null);
      return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host === "youtu.be") {
      const id = u.pathname.slice(1);
      return /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host === "vimeo.com") {
      const id = u.pathname.slice(1);
      return /^\d{5,12}$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    /* invalid URL */
  }
  return null;
}
