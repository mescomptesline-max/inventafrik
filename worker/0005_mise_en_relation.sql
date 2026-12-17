-- InventAfrik phase 15: matching (favorites, interests, messaging,
-- in-app notifications).
--
-- Reuses the historical tables verified on staging D1 (backup
-- 2026-12-14): favorites(user_id, invention_id, created_at),
-- expressions_of_interest(id, invention_id, investor_user_id, message,
-- status submitted|viewed|accepted|declined|withdrawn,
-- UNIQUE(invention_id, investor_user_id)),
-- conversations / conversation_members(last_read_at) / messages.
--
-- This migration only ADDS what is missing, with CREATE ... IF NOT
-- EXISTS throughout, so it is additive and safe to re-run:
-- - notifications: in-app notifications (no email channel yet);
-- - conversation_links: ties a conversation to the accepted interest
--   and invention that opened it, and carries the block state. A link
--   table is used instead of ALTER TABLE ... ADD COLUMN because SQLite
--   has no ADD COLUMN IF NOT EXISTS, which would break idempotency.

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('interest_received','interest_accepted','interest_declined','message_received')),
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  invention_id TEXT REFERENCES inventions(id) ON DELETE CASCADE,
  interest_id TEXT REFERENCES expressions_of_interest(id) ON DELETE CASCADE,
  conversation_id TEXT REFERENCES conversations(id) ON DELETE CASCADE,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS conversation_links (
  conversation_id TEXT PRIMARY KEY REFERENCES conversations(id) ON DELETE CASCADE,
  interest_id TEXT NOT NULL UNIQUE REFERENCES expressions_of_interest(id) ON DELETE CASCADE,
  invention_id TEXT NOT NULL REFERENCES inventions(id) ON DELETE CASCADE,
  blocked_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  blocked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_interest_invention_status ON expressions_of_interest(invention_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id, created_at DESC);

INSERT OR IGNORE INTO schema_migrations(version, name)
VALUES ('0005', 'mise_en_relation');
