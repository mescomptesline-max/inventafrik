import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../../worker/index.js';

const ORIGIN = 'https://inventafrik-staging.cyberagonet.workers.dev';

// Real SQLite behind a D1-shaped adapter: the actual SQL of worker/*.js
// (including the public catalogue in index.js) runs against the real
// staging schema subset, CHECK constraints included.
const SCHEMA = `
CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT, email_normalized TEXT UNIQUE, phone_e164 TEXT UNIQUE,
  password_hash TEXT, display_name TEXT NOT NULL,
  account_status TEXT NOT NULL DEFAULT 'pending' CHECK (account_status IN ('pending','active','suspended','closed','rejected')),
  email_verified_at TEXT, phone_verified_at TEXT, last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE user_roles (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('inventor','investor','partner','admin')),
  assigned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), PRIMARY KEY (user_id, role));
CREATE TABLE profiles (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, country_code TEXT, city TEXT,
  organization_name TEXT, biography TEXT, website_url TEXT, avatar_object_key TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'fr' CHECK (preferred_language IN ('fr','en')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE auth_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), ip_hash TEXT, user_agent TEXT);
CREATE TABLE auth_rate_limits (key_hash TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL, blocked_until TEXT);
CREATE TABLE invention_domains (id TEXT PRIMARY KEY, name_fr TEXT NOT NULL, name_en TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE, parent_id TEXT REFERENCES invention_domains(id),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)));
CREATE TABLE inventions (id TEXT PRIMARY KEY, inventor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  domain_id TEXT REFERENCES invention_domains(id), country_code TEXT, title TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  public_summary TEXT NOT NULL, full_description TEXT NOT NULL, problem_statement TEXT, solution_description TEXT,
  innovation_stage TEXT CHECK (innovation_stage IS NULL OR innovation_stage IN ('concept','prototype','tested','market_ready','commercialized')),
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft','pending_review','published','rejected','archived')),
  moderation_note TEXT, published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE invention_media (id TEXT PRIMARY KEY, invention_id TEXT NOT NULL REFERENCES inventions(id) ON DELETE CASCADE,
  media_kind TEXT NOT NULL CHECK (media_kind IN ('image','video','document','other')),
  access_level TEXT NOT NULL CHECK (access_level IN ('public','authenticated','restricted')),
  bucket_name TEXT NOT NULL CHECK (bucket_name IN ('inventafrik-staging-public','inventafrik-staging-private')),
  object_key TEXT NOT NULL, original_filename TEXT, mime_type TEXT,
  size_bytes INTEGER CHECK (size_bytes IS NULL OR size_bytes >= 0),
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), UNIQUE(bucket_name, object_key));
CREATE TABLE audit_logs (id TEXT PRIMARY KEY, actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE moderation_actions (id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('user','invention','message','proposal')),
  target_id TEXT NOT NULL, moderator_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL, reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
`;

function makeDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA);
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
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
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
  const user = sqlite.prepare('INSERT INTO users(id,email,email_normalized,display_name,account_status) VALUES(?,?,?,?,?)');
  const role = sqlite.prepare('INSERT INTO user_roles(user_id,role) VALUES(?,?)');
  const session = sqlite.prepare('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES(?,?,?)');
  const expires = new Date(Date.now() + 86400000).toISOString();
  const seed = async (id, email, name, roles, status, token) => {
    user.run(id, email, email, name, status);
    for (const r of roles) role.run(id, r);
    if (token) session.run(await sha256Hex(token), id, expires);
  };
  await seed('admin-1', 'admin@example.org', 'Admin', ['admin'], 'active', 'admin-token');
  await seed('inv-1', 'awa@example.org', 'Awa', ['inventor'], 'active', 'awa-token');
  await seed('inv-2', 'kofi@example.org', 'Kofi', ['inventor'], 'active', 'kofi-token');
  await seed('inv-pending', 'pending@example.org', 'Pending', ['inventor'], 'pending', 'pending-token');
  await seed('inv-suspended', 'suspended@example.org', 'Suspended', ['inventor'], 'suspended', 'suspended-token');
  await seed('investor-1', 'investor@example.org', 'Investor', ['investor'], 'active', 'investor-token');
  sqlite.prepare('INSERT INTO invention_domains(id,name_fr,name_en,slug,is_active) VALUES(?,?,?,?,?)')
    .run('dom-agri', 'Agriculture', 'Agriculture', 'agriculture', 1);
  sqlite.prepare('INSERT INTO invention_domains(id,name_fr,name_en,slug,is_active) VALUES(?,?,?,?,?)')
    .run('dom-off', 'Inactif', 'Inactive', 'inactif', 0);
  return { env: { DB }, sqlite };
}

function req(path, { method = 'GET', token, body } = {}) {
  const headers = { origin: ORIGIN, 'content-type': 'application/json' };
  if (token) headers.cookie = `ia_session=${token}`;
  return new Request(`${ORIGIN}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
}

const VALID = {
  title: 'Séchoir solaire pour mangues',
  summary: 'Un séchoir solaire low-cost qui réduit les pertes post-récolte de mangues.',
  description: 'Description complète du séchoir : structure, matériaux locaux, capacité de séchage et résultats des tests terrain menés avec des coopératives.',
  domainId: 'dom-agri', countryCode: 'ci', stage: 'prototype',
};

async function createDraft(env, token = 'awa-token', body = VALID) {
  const res = await worker.fetch(req('/api/v1/my/inventions', { method: 'POST', token, body }), env);
  assert.equal(res.status, 201);
  return (await res.json()).data;
}

test('active inventor creates a draft with a unique slug; validation is enforced', async () => {
  const { env } = await fixture();
  const draft = await createDraft(env);
  assert.equal(draft.status, 'draft');
  assert.equal(draft.countryCode, 'CI');
  assert.match(draft.slug, /^sechoir-solaire-pour-mangues-[0-9a-f]{6}$/);
  const second = await createDraft(env);
  assert.notEqual(second.slug, draft.slug);

  const invalid = await worker.fetch(req('/api/v1/my/inventions', {
    method: 'POST', token: 'awa-token',
    body: { title: 'x', summary: 'court', description: 'trop court', domainId: 'dom-off', countryCode: 'CIV', stage: 'fini' },
  }), env);
  assert.equal(invalid.status, 400);
  const errors = (await invalid.json()).fields;
  assert.deepEqual(Object.keys(errors).sort(), ['countryCode', 'description', 'domainId', 'stage', 'summary', 'title']);
});

test('anonymous, non-active and non-inventor accounts are refused in writing', async () => {
  const { env } = await fixture();
  const anon = await worker.fetch(req('/api/v1/my/inventions', { method: 'POST', body: VALID }), env);
  assert.equal(anon.status, 401);
  for (const token of ['pending-token', 'suspended-token']) {
    const res = await worker.fetch(req('/api/v1/my/inventions', { method: 'POST', token, body: VALID }), env);
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error, 'account_not_active');
  }
  const investor = await worker.fetch(req('/api/v1/my/inventions', { method: 'POST', token: 'investor-token', body: VALID }), env);
  assert.equal(investor.status, 403);
  assert.equal((await investor.json()).error, 'inventor_required');
});

test('strict ownership: another inventor gets 404 on read, edit, delete and submit', async () => {
  const { env } = await fixture();
  const draft = await createDraft(env);
  for (const attempt of [
    req(`/api/v1/my/inventions/${draft.id}`, { token: 'kofi-token' }),
    req(`/api/v1/my/inventions/${draft.id}`, { method: 'PATCH', token: 'kofi-token', body: { title: 'Volé' } }),
    req(`/api/v1/my/inventions/${draft.id}`, { method: 'DELETE', token: 'kofi-token' }),
    req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'kofi-token' }),
  ]) {
    const res = await worker.fetch(attempt, env);
    assert.equal(res.status, 404);
  }
  const mine = await worker.fetch(req('/api/v1/my/inventions', { token: 'kofi-token' }), env);
  assert.equal((await mine.json()).meta.total, 0);
  const stillThere = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}`, { token: 'awa-token' }), env);
  assert.equal(stillThere.status, 200);
});

test('owner edits and deletes a draft; incomplete draft cannot be submitted', async () => {
  const { env } = await fixture();
  const { domainId, countryCode, stage, ...partial } = VALID;
  const draft = await createDraft(env, 'awa-token', partial);
  const submit = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'awa-token' }), env);
  assert.equal(submit.status, 400);
  assert.deepEqual(Object.keys((await submit.json()).fields).sort(), ['countryCode', 'domainId', 'stage']);

  const patched = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}`, {
    method: 'PATCH', token: 'awa-token', body: { domainId, countryCode, stage, title: 'Séchoir solaire v2' },
  }), env);
  assert.equal(patched.status, 200);
  assert.equal((await patched.json()).data.title, 'Séchoir solaire v2');

  const removed = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}`, { method: 'DELETE', token: 'awa-token' }), env);
  assert.equal(removed.status, 200);
  const gone = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}`, { token: 'awa-token' }), env);
  assert.equal(gone.status, 404);
});

test('submit locks the invention; invalid transitions return 409', async () => {
  const { env, sqlite } = await fixture();
  const draft = await createDraft(env);
  const submitted = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'awa-token' }), env);
  assert.equal(submitted.status, 200);
  assert.equal((await submitted.json()).data.status, 'pending_review');

  const again = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'awa-token' }), env);
  assert.equal(again.status, 409);
  const edit = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}`, { method: 'PATCH', token: 'awa-token', body: { title: 'Autre titre' } }), env);
  assert.equal(edit.status, 409);
  const del = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}`, { method: 'DELETE', token: 'awa-token' }), env);
  assert.equal(del.status, 409);
  const audit = sqlite.prepare("SELECT action FROM audit_logs WHERE resource_id=?").all(draft.id);
  assert.deepEqual(audit.map((r) => r.action), ['invention.submit']);
});

test('admin moderation: queue, approve publishes to the public catalogue, audit written', async () => {
  const { env, sqlite } = await fixture();
  const draft = await createDraft(env);
  await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'awa-token' }), env);

  const anon = await worker.fetch(req('/api/v1/admin/inventions'), env);
  assert.equal(anon.status, 401);
  const nonAdmin = await worker.fetch(req('/api/v1/admin/inventions', { token: 'awa-token' }), env);
  assert.equal(nonAdmin.status, 403);
  const queue = await worker.fetch(req('/api/v1/admin/inventions', { token: 'admin-token' }), env);
  const queueBody = await queue.json();
  assert.equal(queueBody.meta.total, 1);
  assert.equal(queueBody.data[0].inventorName, 'Awa');

  const before = await worker.fetch(req('/api/v1/inventions'), env);
  assert.equal((await before.json()).meta.total, 0);

  const approved = await worker.fetch(req(`/api/v1/admin/inventions/${draft.id}/approve`, { method: 'POST', token: 'admin-token' }), env);
  assert.equal(approved.status, 200);
  const approvedBody = await approved.json();
  assert.equal(approvedBody.data.status, 'published');
  assert.ok(approvedBody.data.publishedAt);

  const catalogue = await worker.fetch(req('/api/v1/inventions'), env);
  const catalogueBody = await catalogue.json();
  assert.equal(catalogueBody.meta.total, 1);
  assert.equal(catalogueBody.data[0].slug, draft.slug);
  const detail = await worker.fetch(req(`/api/v1/inventions/${draft.slug}`), env);
  assert.equal(detail.status, 200);

  const again = await worker.fetch(req(`/api/v1/admin/inventions/${draft.id}/approve`, { method: 'POST', token: 'admin-token' }), env);
  assert.equal(again.status, 409);
  const audit = sqlite.prepare("SELECT action FROM audit_logs WHERE resource_id=? ORDER BY created_at, action").all(draft.id);
  assert.deepEqual(audit.map((r) => r.action).sort(), ['invention.approve', 'invention.submit']);
  const moderation = sqlite.prepare('SELECT action, moderator_user_id FROM moderation_actions WHERE target_id=?').all(draft.id);
  assert.deepEqual(moderation.map((r) => ({ ...r })), [{ action: 'approve', moderator_user_id: 'admin-1' }]);
});

test('admin reject requires a reason, owner sees it, edits back to draft and resubmits', async () => {
  const { env, sqlite } = await fixture();
  const draft = await createDraft(env);
  await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'awa-token' }), env);

  const noReason = await worker.fetch(req(`/api/v1/admin/inventions/${draft.id}/reject`, { method: 'POST', token: 'admin-token', body: {} }), env);
  assert.equal(noReason.status, 400);
  const rejected = await worker.fetch(req(`/api/v1/admin/inventions/${draft.id}/reject`, {
    method: 'POST', token: 'admin-token', body: { reason: 'Description insuffisante, précisez les tests terrain.' },
  }), env);
  assert.equal(rejected.status, 200);

  const mine = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}`, { token: 'awa-token' }), env);
  const mineBody = await mine.json();
  assert.equal(mineBody.data.status, 'rejected');
  assert.match(mineBody.data.moderationNote, /tests terrain/);
  const catalogue = await worker.fetch(req('/api/v1/inventions'), env);
  assert.equal((await catalogue.json()).meta.total, 0);

  const edited = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}`, {
    method: 'PATCH', token: 'awa-token', body: { description: `${VALID.description} Tests menés sur trois récoltes avec mesures d'humidité à l'appui.` },
  }), env);
  assert.equal((await edited.json()).data.status, 'draft');
  const resubmitted = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'awa-token' }), env);
  assert.equal(resubmitted.status, 200);
  assert.equal((await resubmitted.json()).data.moderationNote, null);
  const moderation = sqlite.prepare('SELECT action, reason FROM moderation_actions WHERE target_id=?').all(draft.id);
  assert.equal(moderation.length, 1);
  assert.equal(moderation[0].action, 'reject');
  assert.match(moderation[0].reason, /tests terrain/);
});
