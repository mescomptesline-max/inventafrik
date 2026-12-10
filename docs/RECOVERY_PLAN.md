# InventAfrik recovery plan

## Guardrails
- Work only on the InventAfrik staging project and its existing resources.
- Preserve the existing D1 schema; all future changes must be reviewed, additive, versioned and tested.
- Never touch ADS CANANN, Agrichain Global, AssoGes or production resources.
- Do not activate payments, auto-renewals, email delivery or paid services without explicit approval.
- Do not claim a feature or test is complete without exercising it.

## Phase 0 — source recovery and stabilization
- [x] Extract the uploaded Arena AI ZIP.
- [x] Inventory source, routes, schema and documented gaps.
- [x] Normalize package metadata and add missing declared dependencies.
- [x] Record a staged recovery plan.
- [x] Add the official French and English brand assets to `public/brand/`.
- [x] Remove Node filesystem checks from the shared Logo component.
- [x] Inspect existing staging D1 tables and confirm their initial data state without modifying them.
- [x] Document the PostgreSQL/D1 model incompatibilities.
- [ ] Install dependencies and run static checks (blocked by DNS/network resolution to npm registry).

## Phase 1 — Workers runtime compatibility
- [ ] Run `vinext check` and evaluate App Router compatibility.
- [ ] Add vinext in parallel without removing the existing Next.js scripts.
- [ ] Replace Node-only storage and password code with Workers-compatible implementations.
- [ ] Connect the D1 and R2 bindings through Cloudflare runtime APIs.
- [ ] Validate route handlers, authentication, cookies and uploads in a local Worker runtime.

## Phase 2 — D1 data model
- [x] Produce a field-by-field mapping from the Arena PostgreSQL schema to the existing D1 schema (`docs/D1_MAPPING_MATRIX.md`).
- [ ] Choose a non-destructive migration strategy; do not push the PostgreSQL schema into D1.
- [ ] Add only missing structures after a reviewed migration and backup plan.
- [ ] Test foreign keys, uniqueness, status transitions and authorization boundaries.

## Phase 3 — functional and security validation
- [ ] Validate registration, login, logout, password changes and role isolation.
- [ ] Validate public/private invention visibility and private document access.
- [ ] Validate favorites, interests, proposals, conversations, messages and notifications.
- [ ] Validate moderation, verification, membership and audit logs.
- [ ] Verify all payment flows remain disabled until a real provider and webhook verification are configured.
- [ ] Run tests, accessibility checks, responsive checks and staging smoke tests.

## Phase 4 — staging deployment
- [ ] Build the Worker bundle successfully.
- [ ] Review deployment diff and bindings.
- [ ] Deploy only to `inventafrik-staging` after checks pass.
- [ ] Verify health, key pages, API routes, logs and rollback readiness.

## Phase 3 — API Cloudflare D1 (read-only)

- Added `worker/index.js`, an ES module Worker using the existing D1 schema directly.
- Exposed `/health`, `/api/v1/domains`, `/api/v1/inventions` and `/api/v1/inventions/:slug`.
- Public catalogue queries are restricted to `publication_status = 'published'` and media to `access_level = 'public'` in the existing public R2 bucket.
- No D1 migration or write operation is needed for this phase.
- Added isolated Node tests in `tests/worker/api.test.mjs`.
- Actual read-only SQL probes against the staging D1 database confirmed all three catalogue query shapes parse successfully.

### Remaining before release

- Deploy the Worker module with the existing D1 and R2 bindings after confirming the Worker settings metadata is preserved.
- Add authenticated identity/session endpoints and additive schema migration only after an export/backup and migration review.
- Port the full UI away from Node/PostgreSQL assumptions; no claim is made that the Next.js application is currently Workers-compatible.
