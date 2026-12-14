# InventAfrik Worker API (Cloudflare staging)

This Worker is deliberately aligned with the existing InventAfrik D1 core schema. It does not use the Arena PostgreSQL schema or Drizzle's PostgreSQL adapter.

## D1 migration

Apply `0002_auth_profiles.sql` only to the InventAfrik staging database. It is additive and creates:

- `auth_sessions`: opaque session token hashes, user foreign key, expiry and last-seen metadata.
- `auth_rate_limits`: hashed login rate-limit keys and temporary lockout timestamps.

It does not drop, rename, truncate, or recreate any existing table. Migration `0001` and the existing core tables remain intact.

## Authentication API

All state-changing endpoints require a matching HTTPS `Origin` header and are intended to be called same-origin from the deployed application. Session cookie: `ia_session` (`HttpOnly`, `Secure`, `SameSite=Lax`, path `/`, 14 days). Only SHA-256 token digests are stored in D1.

- `POST /api/v1/auth/register` — creates an account with role `inventor`, `investor`, or `partner`; creates matching `profiles` and role-specific profile row. Public admin registration is forbidden. Password minimum: 12 characters, letters and digits. New accounts start in `pending` status and cannot authenticate until approved/activated.
- `POST /api/v1/auth/login` — email/password authentication, PBKDF2-HMAC-SHA-256 (100,000 iterations — the Cloudflare Workers WebCrypto ceiling; see `docs/PHASE7_PBKDF2_COMPATIBILITY.md`), 8 attempts per 15-minute window, 15-minute lockout.
- `POST /api/v1/auth/logout` — revokes the server-side session and expires the cookie.
- `GET /api/v1/auth/me` — current authenticated account and assigned roles.
- `GET /api/v1/profile` — profile and role-specific profile data.
- `PATCH /api/v1/profile` — updates the signed-in user's name and profile data only.

The current D1 `users` table is empty at the time of migration. Existing Argon2 password hashes from the Arena PostgreSQL schema are not migrated or verified by this Worker. If an Argon2 user import is ever required, it must be handled through a dedicated password-reset flow rather than weakening verification.

## Operational notes

- Never accept a `role=admin` during public registration.
- Do not put raw session tokens or passwords in logs.
- The application must provide an administrator-controlled approval path for `pending` accounts before general launch.
- Password reset, email verification, MFA, account recovery and admin account bootstrap are not yet implemented.
- API is same-origin by design; do not enable credentialed wildcard CORS.
