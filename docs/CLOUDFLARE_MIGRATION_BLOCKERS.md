# InventAfrik — Cloudflare migration assessment

Date: 2026-12-08
Target: `inventafrik-staging` only

## 1. Existing staging resources (read-only inspection)

- Worker: `inventafrik-staging`
- D1: `inventafrik-staging` (`a833f7c1-a801-4dd7-b983-89914562c726`)
- R2 public: `inventafrik-staging-public`
- R2 private: `inventafrik-staging-private`
- Worker bindings already configured: `DB`, `PUBLIC_MEDIA`, `PRIVATE_DOCUMENTS`

A read-only D1 inspection confirmed 22 existing application tables. All application tables were empty at inspection time; `schema_migrations` contained its initial migration row. No D1 write or resource modification was performed during this inspection.

## 2. Why the Arena application cannot be deployed unchanged

The uploaded source is a Next.js 16 / React 19 application using PostgreSQL Drizzle (`drizzle-orm/node-postgres`, `pg`) and a Node.js filesystem storage driver. It is not a Cloudflare Workers application yet.

Specific incompatibilities:

- `src/db/index.ts` requires `DATABASE_URL` and creates a PostgreSQL `Pool`.
- `src/db/schema.ts` defines 28 PostgreSQL tables. The existing D1 database has a different 22-table SQLite schema.
- The existing D1 schema uses separate `user_roles`, `inventor_profiles`, `investor_profiles`, and `partner_profiles`; the Arena schema stores one role directly on `users` and merges several profile fields into `profiles`.
- Existing D1 names and columns differ: `invention_domains` vs `domains`; `inventor_user_id` vs `owner_id`; `public_summary` vs `summary`; `full_description` vs `description`; `publication_status` vs `status`; `subscriptions` vs `memberships`; `expressions_of_interest` vs `interests`; `conversation_members` vs `conversation_participants`; `verification_requests` vs `verifications`.
- Existing D1 has domain-specific `invention_needs`, `ip_protection_records`, and role/profile tables absent from the Arena model.
- Arena adds `sessions`, `rate_limits`, `invention_documents`, `invention_views`, `message_attachments`, `notifications`, `payments`, `payment_events`, `reports`, `contact_messages`, `settings`, `contents`, and `translation_overrides`, which are not all present in the current D1 schema.
- `src/lib/storage.ts` imports `node:fs` and `node:path`; the R2 adapter is currently a stub.
- `src/lib/password.ts` depends on native `@node-rs/argon2`; this needs a Workers-compatible password-hashing strategy and a deliberate compatibility plan for existing hashes.
- `src/components/Logo.tsx` previously checked files with `node:fs` and `process.cwd()`, which is unnecessary for static assets and incompatible with edge execution. This was corrected in this recovery pass.

## 3. Safe migration strategy

1. Keep the current 22-table D1 schema intact. Do not rename, drop, truncate, or overwrite it.
2. Keep the Next.js Node toolchain intact while evaluating Cloudflare compatibility in parallel.
3. Run the official vinext compatibility scanner and add vinext non-destructively once package installation is available. Cloudflare's current guidance recommends vinext for new Next.js-on-Workers migrations; it remains beta, so critical routes must be tested before deployment.
4. Convert the Drizzle model to SQLite/D1 and map application queries explicitly. Prefer a migration that is additive and versioned. Do not run `drizzle-kit push` against the existing D1 database.
5. Implement D1 access through the `DB` binding and R2 through `PUBLIC_MEDIA` / `PRIVATE_DOCUMENTS` bindings. Private objects must only be served after server-side authorization.
6. Replace or isolate Node-only password and filesystem code before any Worker build.
7. Run unit/integration tests, D1 migration checks, worker preview smoke tests, and security checks before deploying to the existing staging Worker.

## 4. Current environment limitation

The package registry could not be resolved from the execution environment (`registry.npmjs.org` DNS lookup failed). Therefore dependency installation, vinext compatibility scanning, typecheck, tests, and production build could not be executed in this pass. No successful build or test result is claimed.

## 5. Explicit non-actions

- No D1 migration was applied.
- No D1 table was altered or deleted.
- No R2 object was uploaded or deleted.
- No Worker version was deployed.
- No production or unrelated project was accessed or modified.
- No payment provider, email provider, or paid service was activated.
