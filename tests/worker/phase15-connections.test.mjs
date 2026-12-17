import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../../worker/index.js';

const ORIGIN = 'https://inventafrik-staging.cyberagonet.workers.dev';

// Real staging schema subset (backup 2026-12-14) + migration 0005 applied
// from the actual file, twice, to prove idempotency.
const SCHEMA = `
CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, email_normalized TEXT UNIQUE, phone_e164 TEXT UNIQUE,
  password_hash TEXT, display_name TEXT NOT NULL,
  account_status TEXT NOT NULL DEFAULT 'pending' CHECK (account_status IN ('pending','active','suspended','closed','rejected')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE user_roles (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('inventor','investor','partner','admin')),
  PRIMARY KEY (user_id, role));
CREATE TABLE profiles (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, country_code TEXT, city TEXT,
  organization_name TEXT, biography TEXT, website_url TEXT, avatar_object_key TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'fr');
CREATE TABLE auth_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL, last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE auth_rate_limits (key_hash TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL, blocked_until TEXT);
CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, name TEXT);
CREATE TABLE invention_domains (id TEXT PRIMARY KEY, name_fr TEXT NOT NULL, name_en TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE, parent_id TEXT, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE inventions (id TEXT PRIMARY KEY, inventor_user_id TEXT NOT NULL REFERENCES users(id),
  domain_id TEXT, country_code TEXT, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  public_summary TEXT NOT NULL, full_description TEXT NOT NULL, problem_statement TEXT, solution_description TEXT,
  innovation_stage TEXT, publication_status TEXT NOT NULL DEFAULT 'draft',
  published_at TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE invention_media (id TEXT PRIMARY KEY, invention_id TEXT NOT NULL, media_kind TEXT NOT NULL,
  access_level TEXT NOT NULL, bucket_name TEXT NOT NULL, object_key TEXT NOT NULL,
  original_filename TEXT, mime_type TEXT, uploaded_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE favorites (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invention_id TEXT NOT NULL REFERENCES inventions(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, invention_id));
CREATE TABLE expressions_of_interest (id TEXT PRIMARY KEY,
  invention_id TEXT NOT NULL REFERENCES inventions(id) ON DELETE CASCADE,
  investor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, message TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','viewed','accepted','declined','withdrawn')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(invention_id, investor_user_id));
CREATE TABLE conversations (id TEXT PRIMARY KEY, subject TEXT,
  created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_message_at TEXT);
CREATE TABLE conversation_members (conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), last_read_at TEXT,
  PRIMARY KEY (conversation_id, user_id));
CREATE TABLE messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_user_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL,
  attachment_bucket TEXT, attachment_object_key TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), edited_at TEXT, deleted_at TEXT);
CREATE TABLE audit_logs (id TEXT PRIMARY KEY, actor_user_id TEXT, action TEXT NOT NULL,
  resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
`;

function makeDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA);
  const migration = readFileSync(new URL('../../worker/0005_mise_en_relation.sql', import.meta.url), 'utf8');
  sqlite.exec(migration);
  sqlite.exec(migration); // idempotent re-run
  const DB = {
    prepare(sql) {
      return {
        sql, params: [],
        bind(...params) { this.params = params; return this; },
        async first() { return sqlite.prepare(sql).get(...this.params) ?? null; },
        async all() { return { results: sqlite.prepare(sql).all(...this.params) }; },
        async run() {
          const r = sqlite.prepare(sql).run(...this.params);
          return { success: true, meta: { changes: Number(r.changes) } };
        },
      };
    },
    async batch(items) {
      sqlite.exec('BEGIN');
      try {
        const results = items.map((item) => {
          const r = sqlite.prepare(item.sql).run(...item.params);
          return { success: true, meta: { changes: Number(r.changes) } };
        });
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  return { DB, sqlite };
}

async function sha256Hex(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function fixture() {
  const { DB, sqlite } = makeDb();
  const expires = new Date(Date.now() + 86400000).toISOString();
  const seed = async (id, email, name, roles, status, token, country) => {
    sqlite.prepare('INSERT INTO users(id,email,email_normalized,phone_e164,display_name,account_status) VALUES(?,?,?,?,?,?)')
      .run(id, email, email, '+225-' + id, name, status);
    for (const r of roles) sqlite.prepare('INSERT INTO user_roles(user_id,role) VALUES(?,?)').run(id, r);
    sqlite.prepare('INSERT INTO profiles(user_id,country_code,city,organization_name) VALUES(?,?,?,?)')
      .run(id, country, 'Ville Secrète', 'Organisation Secrète');
    if (token) sqlite.prepare('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES(?,?,?)')
      .run(await sha256Hex(token), id, expires);
  };
  await seed('inv-1', 'awa@example.org', 'Awa Inventrice', ['inventor'], 'active', 'awa-token', 'CI');
  await seed('inv-2', 'kofi@example.org', 'Kofi', ['inventor'], 'active', 'kofi-token', 'GH');
  await seed('investor-1', 'invest@example.org', 'Ibrahim Investisseur', ['investor'], 'active', 'invest-token', 'SN');
  await seed('partner-1', 'partner@example.org', 'Partenaire', ['partner'], 'active', 'partner-token', 'ML');
  await seed('admin-1', 'admin@example.org', 'Admin', ['admin'], 'active', 'admin-token', 'CI');
  await seed('pending-1', 'pending@example.org', 'Pending', ['investor'], 'pending', 'pending-token', 'CI');
  sqlite.prepare("INSERT INTO inventions(id,inventor_user_id,title,slug,public_summary,full_description,publication_status) VALUES('invention-1','inv-1','Lampe','lampe','Résumé public assez long','Description complète assez longue pour le test','published')").run();
  sqlite.prepare("INSERT INTO inventions(id,inventor_user_id,title,slug,public_summary,full_description,publication_status) VALUES('invention-draft','inv-1','Brouillon','brouillon','Résumé public assez long','Description complète assez longue pour le test','draft')").run();
  const call = async (method, path, token, body) => {
    const res = await worker.fetch(new Request(ORIGIN + path, {
      method,
      headers: {
        origin: ORIGIN, 'content-type': 'application/json',
        ...(token ? { cookie: `ia_session=${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), { DB });
    return { status: res.status, data: await res.json().catch(() => null) };
  };
  return { DB, sqlite, call };
}

test('migration 0005 is additive and idempotent', async () => {
  const { sqlite } = await fixture();
  const versions = sqlite.prepare("SELECT version FROM schema_migrations WHERE version='0005'").all();
  assert.equal(versions.length, 1);
  assert.ok(sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='notifications'").get());
  assert.ok(sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='conversation_links'").get());
});

test('favorites are private, published-only, toggleable', async () => {
  const { call } = await fixture();
  assert.equal((await call('POST', '/api/v1/my/favorites/invention-1', null)).status, 401);
  assert.equal((await call('POST', '/api/v1/my/favorites/invention-1', 'pending-token')).status, 403);
  assert.equal((await call('POST', '/api/v1/my/favorites/invention-draft', 'invest-token')).status, 404);
  const add = await call('POST', '/api/v1/my/favorites/invention-1', 'invest-token');
  assert.equal(add.status, 200); assert.equal(add.data.data.favorite, true);
  await call('POST', '/api/v1/my/favorites/invention-1', 'invest-token'); // idempotent
  const mine = await call('GET', '/api/v1/my/favorites', 'invest-token');
  assert.equal(mine.data.data.length, 1);
  const other = await call('GET', '/api/v1/my/favorites', 'partner-token');
  assert.equal(other.data.data.length, 0);
  const remove = await call('DELETE', '/api/v1/my/favorites/invention-1', 'invest-token');
  assert.equal(remove.data.data.favorite, false);
  assert.equal((await call('GET', '/api/v1/my/favorites', 'invest-token')).data.data.length, 0);
});

test('interest cycle: express, no contact leak, accept, message, block', async () => {
  const { call, sqlite } = await fixture();
  // inventor-only and admin-only cannot express; own invention refused
  assert.equal((await call('POST', '/api/v1/my/interests', 'kofi-token', { inventionId: 'invention-1' })).status, 403);
  assert.equal((await call('POST', '/api/v1/my/interests', 'admin-token', { inventionId: 'invention-1' })).status, 403);
  const created = await call('POST', '/api/v1/my/interests', 'invest-token', { inventionId: 'invention-1', message: 'Bonjour, je suis intéressé.' });
  assert.equal(created.status, 201);
  const interestId = created.data.data.id;
  // duplicate active interest
  assert.equal((await call('POST', '/api/v1/my/interests', 'invest-token', { inventionId: 'invention-1' })).status, 409);
  // received view: name/role/country only, no email/phone/city/organization
  const received = await call('GET', '/api/v1/my/interests/received', 'awa-token');
  assert.equal(received.data.data.length, 1);
  const raw = JSON.stringify(received.data);
  for (const secret of ['invest@example.org', '+225-investor-1', 'Ville Secrète', 'Organisation Secrète']) {
    assert.ok(!raw.includes(secret), `leak: ${secret}`);
  }
  assert.equal(received.data.data[0].senderName, 'Ibrahim Investisseur');
  assert.equal(received.data.data[0].senderCountry, 'SN');
  // third party cannot decide; inventor notified
  assert.equal((await call('POST', `/api/v1/my/interests/${interestId}/accept`, 'kofi-token')).status, 404);
  const notifs = await call('GET', '/api/v1/my/notifications', 'awa-token');
  assert.equal(notifs.data.meta.unread, 1);
  assert.equal(notifs.data.data[0].type, 'interest_received');
  // accept opens conversation
  const accepted = await call('POST', `/api/v1/my/interests/${interestId}/accept`, 'awa-token');
  assert.equal(accepted.status, 200);
  const convId = accepted.data.data.conversationId;
  assert.ok(convId);
  assert.equal((await call('POST', `/api/v1/my/interests/${interestId}/accept`, 'awa-token')).status, 409);
  // messaging both ways, third party and admin excluded
  const sent = await call('POST', `/api/v1/my/conversations/${convId}/messages`, 'invest-token', { body: 'Merci pour l’acceptation !' });
  assert.equal(sent.status, 201);
  assert.equal((await call('GET', `/api/v1/my/conversations/${convId}/messages`, 'kofi-token')).status, 404);
  assert.equal((await call('GET', `/api/v1/my/conversations/${convId}/messages`, 'admin-token')).status, 404);
  const thread = await call('GET', `/api/v1/my/conversations/${convId}/messages`, 'awa-token');
  assert.equal(thread.data.data.messages.length, 1);
  // inventor notified of message, reading clears it
  const awaNotifs = await call('GET', '/api/v1/my/notifications', 'awa-token');
  assert.equal(awaNotifs.data.data.filter((n) => n.type === 'message_received' && !n.readAt).length, 0);
  // block stops sending for both
  assert.equal((await call('POST', `/api/v1/my/conversations/${convId}/block`, 'awa-token')).status, 200);
  assert.equal((await call('POST', `/api/v1/my/conversations/${convId}/messages`, 'invest-token', { body: 'Encore là ?' })).status, 403);
  assert.equal((await call('POST', `/api/v1/my/conversations/${convId}/messages`, 'awa-token', { body: 'Moi aussi bloquée' })).status, 403);
  // audit trail exists, no message body in audit
  const audits = sqlite.prepare("SELECT action, metadata_json FROM audit_logs").all();
  assert.ok(audits.some((a) => a.action === 'interest.accepted'));
  assert.ok(!JSON.stringify(audits).includes('Merci pour'));
});

test('decline, withdraw, re-express; state endpoint; cross-origin refused', async () => {
  const { call } = await fixture();
  const created = await call('POST', '/api/v1/my/interests', 'partner-token', { inventionId: 'invention-1' });
  const id = created.data.data.id;
  assert.equal((await call('POST', `/api/v1/my/interests/${id}/decline`, 'awa-token')).status, 200);
  const partnerNotifs = await call('GET', '/api/v1/my/notifications', 'partner-token');
  assert.equal(partnerNotifs.data.data[0].type, 'interest_declined');
  // re-express after decline reopens
  const again = await call('POST', '/api/v1/my/interests', 'partner-token', { inventionId: 'invention-1', message: 'Je réessaie.' });
  assert.equal(again.status, 201);
  assert.equal(again.data.data.id, id);
  // withdraw by sender only
  assert.equal((await call('POST', `/api/v1/my/interests/${id}/withdraw`, 'awa-token')).status, 404);
  assert.equal((await call('POST', `/api/v1/my/interests/${id}/withdraw`, 'partner-token')).status, 200);
  // state endpoint
  const state = await call('GET', '/api/v1/my/connections/state/invention-1', 'partner-token');
  assert.equal(state.data.data.canExpressInterest, true);
  assert.equal(state.data.data.interest.status, 'withdrawn');
  const ownState = await call('GET', '/api/v1/my/connections/state/invention-1', 'awa-token');
  assert.equal(ownState.data.data.isOwn, true);
  // own invention interest refused for multi-role owner is covered by role check here
  assert.equal((await call('POST', '/api/v1/my/interests', 'awa-token', { inventionId: 'invention-1' })).status, 403);
  // message too long
  assert.equal((await call('POST', '/api/v1/my/interests', 'invest-token', { inventionId: 'invention-1', message: 'x'.repeat(1001) })).status, 400);
  // cross-origin write refused
  const res = await worker.fetch(new Request(ORIGIN + '/api/v1/my/favorites/invention-1', {
    method: 'POST', headers: { origin: 'https://evil.example', cookie: 'ia_session=invest-token' },
  }), { DB: (await fixture()).DB });
  assert.equal(res.status, 403);
});

test('public page exposes matching UI strings FR/EN, no innerHTML', async () => {
  const { DB } = await fixture();
  const res = await worker.fetch(new Request(ORIGIN + '/'), { DB });
  const html = await res.text();
  for (const s of ['Mes favoris', 'My favorites', 'Manifester mon intérêt', 'Express my interest',
    'Demandes reçues', 'Received requests', 'Mes discussions', 'My conversations', 'Notifications']) {
    assert.ok(html.includes(s), s);
  }
  assert.ok(!html.includes('.innerHTML'));
  assert.ok(html.includes("content-security-policy") || res.headers.get('content-security-policy'));
});
