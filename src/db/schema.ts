import { sql, type SQL } from "drizzle-orm";
import {
  boolean, check, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import {
  CONTENT_KINDS, INVENTION_STATUSES, MEMBERSHIP_STATUSES, PAYMENT_STATUSES, PROPOSAL_STATUSES, PROPOSAL_TYPES,
  REPORT_STATUSES, ROLES, STAGES, USER_STATUSES, VERIFICATION_STATUSES, VERIFICATION_TYPES,
  type InventionStatus, type ProposalStatus, type ProposalType, type Role, type Stage, type UserStatus,
  type VerificationStatus, type VerificationType,
} from "@/lib/constants";

const inList = (col: AnyPgColumn, vals: readonly string[]): SQL =>
  sql`${col} in (${sql.raw(vals.map((v) => `'${v}'`).join(","))})`;
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();

// ───────────── Identity & access ─────────────
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role").$type<Role>().notNull(),
  status: text("status").$type<UserStatus>().notNull().default("active"),
  locale: text("locale").notNull().default("fr"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
  lastLoginAt: ts("last_login_at"),
}, (t) => [
  uniqueIndex("users_email_uq").on(t.email),
  index("users_role_status_idx").on(t.role, t.status),
  check("users_role_chk", inList(t.role, ROLES)),
  check("users_status_chk", inList(t.status, USER_STATUSES)),
]);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of the cookie token (the raw token is never stored)
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
  lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
  ip: text("ip"),
  userAgent: text("user_agent"),
}, (t) => [index("sessions_user_idx").on(t.userId), index("sessions_exp_idx").on(t.expiresAt)]);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: ts("window_start").notNull().defaultNow(),
  blockedUntil: ts("blocked_until"),
});

export const profiles = pgTable("profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  organization: text("organization"),
  headline: text("headline"),
  bio: text("bio"),
  experience: text("experience"),
  country: text("country"),
  city: text("city"),
  website: text("website"),
  avatarKey: text("avatar_key"), // public bucket key
  publicProfile: boolean("public_profile").notNull().default(false),
  showName: boolean("show_name").notNull().default(false),
  // investor
  investorType: text("investor_type"),
  investMinUsd: integer("invest_min_usd"),
  investMaxUsd: integer("invest_max_usd"),
  sectors: jsonb("sectors").$type<string[]>().notNull().default([]),
  targetCountries: jsonb("target_countries").$type<string[]>().notNull().default([]),
  // partner
  partnerType: text("partner_type"),
  services: text("services"),
  capabilities: text("capabilities"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [index("profiles_public_idx").on(t.publicProfile)]);

// ───────────── Catalogue ─────────────
export const domains = pgTable("domains", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull(),
  nameFr: text("name_fr").notNull(),
  nameEn: text("name_en").notNull(),
  descriptionFr: text("description_fr"),
  descriptionEn: text("description_en"),
  icon: text("icon").notNull().default("lightbulb"),
  active: boolean("active").notNull().default(true),
  position: integer("position").notNull().default(0),
}, (t) => [uniqueIndex("domains_slug_uq").on(t.slug)]);

export const inventions = pgTable("inventions", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  domainId: uuid("domain_id").references(() => domains.id, { onDelete: "set null" }),
  slug: text("slug").notNull(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  description: text("description").notNull().default(""),
  problem: text("problem").notNull().default(""),
  solution: text("solution").notNull().default(""),
  technicalSpecs: text("technical_specs").notNull().default(""),
  applicationField: text("application_field"),
  keywords: text("keywords").notNull().default(""),
  country: text("country").notNull(),
  region: text("region"),
  city: text("city"),
  stage: text("stage").$type<Stage>().notNull().default("concept"),
  status: text("status").$type<InventionStatus>().notNull().default("draft"),
  // needs
  needsFinancing: boolean("needs_financing").notNull().default(false),
  financingAmountUsd: integer("financing_amount_usd"),
  needsPartnership: boolean("needs_partnership").notNull().default(false),
  needsLicense: boolean("needs_license").notNull().default(false),
  needsManufacturer: boolean("needs_manufacturer").notNull().default(false),
  needsDistributor: boolean("needs_distributor").notNull().default(false),
  needsResearch: boolean("needs_research").notNull().default(false),
  needsDetails: text("needs_details"),
  licenseTerms: text("license_terms"),
  // intellectual property (declared by the inventor; badges only come from approved verifications)
  ipDeclaration: text("ip_declaration"),
  mainMediaId: uuid("main_media_id"),
  views: integer("views").notNull().default(0),
  moderationNote: text("moderation_note"),
  isDemo: boolean("is_demo").notNull().default(false),
  publishedAt: ts("published_at"),
  createdAt: createdAt(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("inventions_slug_uq").on(t.slug),
  index("inventions_owner_idx").on(t.ownerId),
  index("inventions_status_pub_idx").on(t.status, t.publishedAt),
  index("inventions_filter_idx").on(t.country, t.stage, t.domainId),
  check("inventions_status_chk", inList(t.status, INVENTION_STATUSES)),
  check("inventions_stage_chk", inList(t.stage, STAGES)),
]);

export const inventionMedia = pgTable("invention_media", {
  id: uuid("id").primaryKey().defaultRandom(),
  inventionId: uuid("invention_id").notNull().references(() => inventions.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"image" | "video">().notNull(),
  storageKey: text("storage_key"), // public bucket (images)
  videoUrl: text("video_url"),     // external embed (YouTube/Vimeo)
  caption: text("caption"),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [index("media_invention_idx").on(t.inventionId, t.position)]);

export const inventionDocuments = pgTable("invention_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  inventionId: uuid("invention_id").notNull().references(() => inventions.id, { onDelete: "cascade" }),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("technical"), // technical | intellectual_property
  storageKey: text("storage_key").notNull(), // PRIVATE bucket
  filename: text("filename").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  createdAt: createdAt(),
}, (t) => [index("docs_invention_idx").on(t.inventionId)]);

export const inventionViews = pgTable("invention_views", {
  id: uuid("id").primaryKey().defaultRandom(),
  inventionId: uuid("invention_id").notNull().references(() => inventions.id, { onDelete: "cascade" }),
  viewerId: uuid("viewer_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("views_invention_idx").on(t.inventionId, t.createdAt)]);

export const favorites = pgTable("favorites", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  inventionId: uuid("invention_id").notNull().references(() => inventions.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.inventionId] }), index("fav_invention_idx").on(t.inventionId)]);

// ───────────── Connections ─────────────
export const interests = pgTable("interests", {
  id: uuid("id").primaryKey().defaultRandom(),
  inventionId: uuid("invention_id").notNull().references(() => inventions.id, { onDelete: "cascade" }),
  fromUserId: uuid("from_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  message: text("message"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("interests_uq").on(t.inventionId, t.fromUserId), index("interests_from_idx").on(t.fromUserId)]);

export const proposals = pgTable("proposals", {
  id: uuid("id").primaryKey().defaultRandom(),
  inventionId: uuid("invention_id").notNull().references(() => inventions.id, { onDelete: "cascade" }),
  fromUserId: uuid("from_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  toUserId: uuid("to_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").$type<ProposalType>().notNull(),
  subject: text("subject").notNull(),
  description: text("description").notNull(),
  amountUsd: numeric("amount_usd", { precision: 14, scale: 2 }),
  extra: text("extra"),
  status: text("status").$type<ProposalStatus>().notNull().default("submitted"),
  createdAt: createdAt(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  index("proposals_from_idx").on(t.fromUserId, t.createdAt),
  index("proposals_to_idx").on(t.toUserId, t.createdAt),
  index("proposals_invention_idx").on(t.inventionId),
  check("proposals_type_chk", inList(t.type, PROPOSAL_TYPES)),
  check("proposals_status_chk", inList(t.status, PROPOSAL_STATUSES)),
  check("proposals_amount_chk", sql`${t.amountUsd} is null or ${t.amountUsd} >= 0`),
]);

export const conversations = pgTable("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  inventionId: uuid("invention_id").references(() => inventions.id, { onDelete: "set null" }),
  subject: text("subject"),
  createdAt: createdAt(),
  lastMessageAt: ts("last_message_at").notNull().defaultNow(),
});

export const conversationParticipants = pgTable("conversation_participants", {
  conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  lastReadAt: ts("last_read_at"),
}, (t) => [primaryKey({ columns: [t.conversationId, t.userId] }), index("cp_user_idx").on(t.userId)]);

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  senderId: uuid("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  createdAt: createdAt(),
}, (t) => [index("messages_conv_idx").on(t.conversationId, t.createdAt)]);

export const messageAttachments = pgTable("message_attachments", {
  id: uuid("id").primaryKey().defaultRandom(),
  messageId: uuid("message_id").notNull().references(() => messages.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(), // PRIVATE bucket
  filename: text("filename").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
}, (t) => [index("att_message_idx").on(t.messageId)]);

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  params: jsonb("params").$type<Record<string, string>>().notNull().default({}), // translated at render time
  link: text("link"),
  readAt: ts("read_at"),
  createdAt: createdAt(),
}, (t) => [index("notif_user_idx").on(t.userId, t.readAt, t.createdAt)]);

// ───────────── Verification ─────────────
export const verifications = pgTable("verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  inventionId: uuid("invention_id").references(() => inventions.id, { onDelete: "cascade" }),
  type: text("type").$type<VerificationType>().notNull(),
  status: text("status").$type<VerificationStatus>().notNull().default("pending"),
  note: text("note"),
  adminNote: text("admin_note"),
  reviewerId: uuid("reviewer_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  index("verif_user_idx").on(t.userId),
  index("verif_status_idx").on(t.status, t.createdAt),
  check("verif_type_chk", inList(t.type, VERIFICATION_TYPES)),
  check("verif_status_chk", inList(t.status, VERIFICATION_STATUSES)),
]);

export const verificationDocuments = pgTable("verification_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  verificationId: uuid("verification_id").notNull().references(() => verifications.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(), // PRIVATE bucket
  filename: text("filename").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  createdAt: createdAt(),
}, (t) => [index("vdocs_verif_idx").on(t.verificationId)]);

// ───────────── Memberships & payments (no real provider wired yet) ─────────────
export const memberships = pgTable("memberships", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  plan: text("plan").notNull().default("inventor_annual"),
  status: text("status").notNull().default("pending"),
  source: text("source").notNull().default("payment"), // payment | admin_grant
  startsAt: ts("starts_at"),
  expiresAt: ts("expires_at"),
  autoRenew: boolean("auto_renew").notNull().default(false),
  autoRenewConsentAt: ts("auto_renew_consent_at"),
  expiryNotifiedAt: ts("expiry_notified_at"),
  createdAt: createdAt(),
}, (t) => [
  index("memberships_user_idx").on(t.userId, t.status),
  check("memberships_status_chk", inList(t.status, MEMBERSHIP_STATUSES)),
]);

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  membershipId: uuid("membership_id").references(() => memberships.id, { onDelete: "set null" }),
  amountUsd: numeric("amount_usd", { precision: 12, scale: 2 }).notNull(),
  status: text("status").notNull().default("pending"),
  provider: text("provider").notNull(),
  providerReference: text("provider_reference"),
  failureReason: text("failure_reason"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("payments_provider_ref_uq").on(t.provider, t.providerReference),
  index("payments_user_idx").on(t.userId, t.createdAt),
  check("payments_status_chk", inList(t.status, PAYMENT_STATUSES)),
]);

export const paymentEvents = pgTable("payment_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  provider: text("provider").notNull(),
  eventId: text("event_id").notNull(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  processedAt: ts("processed_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("payment_events_uq").on(t.provider, t.eventId)]); // idempotency

// ───────────── Moderation, content, admin ─────────────
export const reports = pgTable("reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  reporterId: uuid("reporter_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  targetType: text("target_type").notNull(),
  targetId: text("target_id").notNull(),
  reason: text("reason").notNull(),
  details: text("details"),
  status: text("status").notNull().default("open"),
  resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("reports_status_idx").on(t.status, t.createdAt), check("reports_status_chk", inList(t.status, REPORT_STATUSES))]);

export const contactMessages = pgTable("contact_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  handled: boolean("handled").notNull().default(false),
  createdAt: createdAt(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
  ip: text("ip"),
  createdAt: createdAt(),
}, (t) => [index("audit_created_idx").on(t.createdAt), index("audit_actor_idx").on(t.actorId), index("audit_action_idx").on(t.action)]);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const contents = pgTable("contents", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(), // page | news | opportunity
  slug: text("slug").notNull(),
  titleFr: text("title_fr").notNull(),
  titleEn: text("title_en").notNull(),
  bodyFr: text("body_fr").notNull().default(""),
  bodyEn: text("body_en").notNull().default(""),
  published: boolean("published").notNull().default(false),
  publishedAt: ts("published_at"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("contents_slug_uq").on(t.slug), index("contents_kind_idx").on(t.kind, t.published), check("contents_kind_chk", inList(t.kind, CONTENT_KINDS))]);

export const translationOverrides = pgTable("translation_overrides", {
  locale: text("locale").notNull(),
  key: text("key").notNull(),
  value: text("value").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.locale, t.key] })]);
