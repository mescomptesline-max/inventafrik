-- Migration 0003 — allow users.account_status = 'rejected' (phase 8 identity).
--
-- Verified read-only on staging D1 on 2026-12-14: the historical constraint is
--   account_status TEXT NOT NULL DEFAULT 'pending'
--     CHECK (account_status IN ('pending','active','suspended','closed'))
-- so the 'rejected' status written by worker/admin.js would be REFUSED by the
-- database. SQLite cannot alter a CHECK constraint in place: the table is
-- rebuilt with the identical schema plus 'rejected', data copied, then swapped.
--
-- APPLY BEFORE deploying the phase-8 Worker, and only once (check
-- schema_migrations for version '0003' first). The statements below are
-- written to be safely re-runnable in effect (a second run rebuilds the same
-- table again and preserves every row, including 'rejected' ones), but the
-- intended use is a single application, like 0002.
--
-- BEFORE applying, dump the current definition and compare it with the
-- CREATE TABLE below, and list any named indexes on users:
--   SELECT sql FROM sqlite_master WHERE tbl_name = 'users';
-- The column list, uniques and the account_status constraint below match the
-- staging schema read on 2026-12-14. Column types/defaults for the remaining
-- columns follow the historical D1 conventions already used by 0002
-- (TEXT timestamps defaulting to strftime ISO). If the dump shows extra
-- named indexes or different defaults, recreate/adjust them in this file
-- BEFORE applying: dropping the old table drops its named indexes (the
-- UNIQUE auto-indexes on email_normalized/phone_e164 are recreated by the
-- column constraints themselves).
--
-- Foreign keys — READ THIS BEFORE APPLYING WITH DATA.
-- Many tables reference users(id). Child tables reference the table NAME
-- 'users', so the old table is dropped and the new one renamed to 'users'
-- (renaming the old table first would rewrite child references).
--
-- D1 LIMIT (verified against Cloudflare D1 documentation, 2026-12-14):
-- D1 always enforces foreign keys; PRAGMA foreign_keys=OFF cannot change
-- that inside a query/migration, and PRAGMA defer_foreign_keys=on only
-- defers constraint CHECKS to the end of the transaction — it does NOT
-- suppress ON DELETE CASCADE actions. DROP TABLE users therefore fires
-- every ON DELETE CASCADE from child tables (auth_sessions, created by
-- 0002, is one known CASCADE child; the historical tables' FK actions are
-- not documented in this repo). The PRAGMA foreign_keys=OFF/ON pair below
-- makes the file correct on vanilla SQLite (local test) but must be assumed
-- IGNORED by D1.
--
-- Consequently this migration is safe as-is only when child tables hold no
-- rows worth keeping — which is the verified staging state on 2026-12-14
-- (0 users, 0 sessions, empty application tables), provided it is applied
-- BEFORE bootstrap/registration, as ordered in docs/PHASE8_IDENTITY.md.
-- Before applying anywhere with data:
--   1. Export a backup (wrangler d1 export) and keep it.
--   2. List incoming foreign keys and their actions, e.g.
--        SELECT name, sql FROM sqlite_master
--        WHERE type='table' AND sql LIKE '%REFERENCES users%';
--      and count rows in every CASCADE child.
--   3. If any CASCADE child has rows, do NOT apply this file directly:
--      detach those children first (rebuild each with its FK demoted to
--      NO ACTION), apply this rebuild, then reattach (rebuild again with
--      CASCADE restored), verifying row counts at each step.
--   4. After applying, run PRAGMA foreign_key_check; (must return no rows)
--      and re-count users and child tables against the pre-migration counts.

PRAGMA foreign_keys = OFF;
PRAGMA defer_foreign_keys = on;

DROP TABLE IF EXISTS users_new_0003;

CREATE TABLE users_new_0003 (
  id TEXT PRIMARY KEY,
  email TEXT,
  email_normalized TEXT UNIQUE,
  phone_e164 TEXT UNIQUE,
  password_hash TEXT,
  display_name TEXT NOT NULL,
  account_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (account_status IN ('pending','active','suspended','closed','rejected')),
  email_verified_at TEXT,
  phone_verified_at TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (email IS NULL OR length(email) <= 254),
  CHECK (phone_e164 IS NULL OR length(phone_e164) <= 20)
);

INSERT INTO users_new_0003 (
  id, email, email_normalized, phone_e164, password_hash, display_name,
  account_status, email_verified_at, phone_verified_at, last_login_at,
  created_at, updated_at
)
SELECT
  id, email, email_normalized, phone_e164, password_hash, display_name,
  account_status, email_verified_at, phone_verified_at, last_login_at,
  created_at, updated_at
FROM users;

DROP TABLE users;

ALTER TABLE users_new_0003 RENAME TO users;

-- Named index present on staging users (verified 2026-12-14); dropping the
-- old table drops it, so recreate it.
CREATE INDEX IF NOT EXISTS idx_users_status ON users(account_status);

INSERT OR IGNORE INTO schema_migrations(version, name)
VALUES ('0003', 'account_status_rejected');

PRAGMA foreign_keys = ON;
