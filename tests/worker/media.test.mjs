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
  const buckets = { public: new Map(), private: new Map() };
  const fakeBucket = (store) => ({
    async put(key, bytes) { store.set(key, new Uint8Array(bytes)); },
    async get(key) { const body = store.get(key); return body ? { body } : null; },
    async delete(key) { store.delete(key); },
  });
  const env = { DB, PUBLIC_MEDIA: fakeBucket(buckets.public), PRIVATE_DOCUMENTS: fakeBucket(buckets.private) };
  return { env, sqlite, buckets };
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

async function createDraft(env, token = 'awa-token') {
  const res = await worker.fetch(req('/api/v1/my/inventions', { method: 'POST', token, body: VALID }), env);
  assert.equal(res.status, 201);
  return (await res.json()).data;
}

// Minimal byte payloads carrying only the real magic signatures.
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const PDF = new TextEncoder().encode('%PDF-1.7\ncontenu du brevet');
const SVG = new TextEncoder().encode('<svg onload="alert(1)"></svg>');

function uploadReq(inventionId, { token = 'awa-token', access = 'public', bytes = PNG, type = 'image/png', name = 'photo.png' } = {}) {
  const form = new FormData();
  form.set('access', access);
  form.set('file', new File([bytes], name, { type }));
  const headers = { origin: ORIGIN };
  if (token) headers.cookie = `ia_session=${token}`;
  return new Request(`${ORIGIN}/api/v1/my/inventions/${inventionId}/media`, { method: 'POST', headers, body: form });
}

async function upload(env, inventionId, options) {
  const res = await worker.fetch(uploadReq(inventionId, options), env);
  assert.equal(res.status, 201, await res.clone().text());
  return (await res.json()).data;
}

test('owner uploads a public image and a private document; rows and objects are coherent', async () => {
  const { env, sqlite, buckets } = await fixture();
  const draft = await createDraft(env);
  const image = await upload(env, draft.id, { name: '../Photo Séchoir.png' });
  assert.equal(image.access, 'public');
  assert.equal(image.kind, 'image');
  assert.equal(image.filename, 'Photo Séchoir.png');
  assert.equal(image.url, `/api/v1/media/${image.id}/content`);
  const doc = await upload(env, draft.id, { access: 'private', bytes: PDF, type: 'application/pdf', name: 'brevet.pdf' });
  assert.equal(doc.access, 'private');
  assert.equal(doc.kind, 'document');

  const rows = sqlite.prepare('SELECT access_level, bucket_name, object_key, uploaded_by FROM invention_media ORDER BY created_at, id').all();
  assert.equal(rows.length, 2);
  const byAccess = Object.fromEntries(rows.map((r) => [r.access_level, r]));
  assert.equal(byAccess.public.bucket_name, 'inventafrik-staging-public');
  assert.equal(byAccess.restricted.bucket_name, 'inventafrik-staging-private');
  assert.match(byAccess.public.object_key, new RegExp(`^inventions/${draft.id}/[0-9a-f-]{36}\\.png$`));
  assert.equal(byAccess.public.uploaded_by, 'inv-1');
  assert.equal(buckets.public.size, 1);
  assert.equal(buckets.private.size, 1);

  const list = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/media`, { token: 'awa-token' }), env);
  const listBody = await list.json();
  assert.equal(listBody.meta.total, 2);
  assert.equal(listBody.meta.max, 12);
});

test('validation: type, signature, size, access and empty file are refused', async () => {
  const { env, buckets } = await fixture();
  const draft = await createDraft(env);
  const cases = [
    [{ bytes: SVG, type: 'image/svg+xml', name: 'x.svg' }, 415], // SVG refused
    [{ bytes: PDF, type: 'application/pdf', name: 'x.pdf' }, 415], // pdf not public
    [{ bytes: JPEG, type: 'image/png', name: 'x.png' }, 415], // signature mismatch
    [{ bytes: new Uint8Array(0), type: 'image/png', name: 'x.png' }, 400], // empty
    [{ access: 'authenticated' }, 400],
  ];
  for (const [options, status] of cases) {
    const res = await worker.fetch(uploadReq(draft.id, options), env);
    assert.equal(res.status, status, JSON.stringify(options));
  }
  const big = new Uint8Array(5 * 1024 * 1024 + 1);
  big.set(PNG.subarray(0, 8));
  const tooBig = await worker.fetch(uploadReq(draft.id, { bytes: big }), env);
  assert.equal(tooBig.status, 413);
  assert.equal(buckets.public.size, 0);
  assert.equal(buckets.private.size, 0);
});

test('ownership and account state: other inventor 404, anonymous 401, non-active 403', async () => {
  const { env } = await fixture();
  const draft = await createDraft(env);
  const image = await upload(env, draft.id);
  assert.equal((await worker.fetch(uploadReq(draft.id, { token: 'kofi-token' }), env)).status, 404);
  assert.equal((await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/media`, { token: 'kofi-token' }), env)).status, 404);
  assert.equal((await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/media/${image.id}`, { method: 'DELETE', token: 'kofi-token' }), env)).status, 404);
  assert.equal((await worker.fetch(uploadReq(draft.id, { token: null }), env)).status, 401);
  assert.equal((await worker.fetch(uploadReq(draft.id, { token: 'pending-token' }), env)).status, 403);
  assert.equal((await worker.fetch(uploadReq(draft.id, { token: 'investor-token' }), env)).status, 403);
});

test('locked invention: upload and delete return 409 once submitted', async () => {
  const { env } = await fixture();
  const draft = await createDraft(env);
  const image = await upload(env, draft.id);
  await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'awa-token' }), env);
  assert.equal((await worker.fetch(uploadReq(draft.id), env)).status, 409);
  assert.equal((await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/media/${image.id}`, { method: 'DELETE', token: 'awa-token' }), env)).status, 409);
});

test('public media: invisible before publication, served to anyone after, safe headers', async () => {
  const { env } = await fixture();
  const draft = await createDraft(env);
  const image = await upload(env, draft.id);
  // Anonymous and other users cannot see a draft's public image.
  assert.equal((await worker.fetch(req(image.url), env)).status, 404);
  assert.equal((await worker.fetch(req(image.url, { token: 'kofi-token' }), env)).status, 404);
  // Owner preview works.
  const preview = await worker.fetch(req(image.url, { token: 'awa-token' }), env);
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get('cache-control'), 'private, no-store');

  await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'awa-token' }), env);
  assert.equal((await worker.fetch(req(image.url), env)).status, 404); // still not published
  await worker.fetch(req(`/api/v1/admin/inventions/${draft.id}/approve`, { method: 'POST', token: 'admin-token' }), env);

  const served = await worker.fetch(req(image.url), env);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/png');
  assert.equal(served.headers.get('x-content-type-options'), 'nosniff');
  assert.match(served.headers.get('content-disposition'), /^inline;/);
  assert.equal(served.headers.get('cache-control'), 'public, max-age=300');
  assert.deepEqual(new Uint8Array(await served.arrayBuffer()), PNG);

  // The public catalogue detail exposes the media id used by this route.
  const detail = await worker.fetch(req(`/api/v1/inventions/${draft.slug}`), env);
  const detailBody = await detail.json();
  assert.equal(detailBody.data.media.length, 1);
  assert.equal(detailBody.data.media[0].id, image.id);
});

test('private document: owner and admin only, attachment, no-store, others get 404', async () => {
  const { env } = await fixture();
  const draft = await createDraft(env);
  const doc = await upload(env, draft.id, { access: 'private', bytes: PDF, type: 'application/pdf', name: 'brevet.pdf' });
  assert.equal((await worker.fetch(req(doc.url), env)).status, 404); // anonymous
  assert.equal((await worker.fetch(req(doc.url, { token: 'kofi-token' }), env)).status, 404); // other inventor
  assert.equal((await worker.fetch(req(doc.url, { token: 'investor-token' }), env)).status, 404);

  for (const token of ['awa-token', 'admin-token']) {
    const served = await worker.fetch(req(doc.url, { token }), env);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('content-type'), 'application/pdf');
    assert.match(served.headers.get('content-disposition'), /^attachment; filename="brevet\.pdf"$/);
    assert.equal(served.headers.get('cache-control'), 'private, no-store');
  }
  // Admin media list for moderation; non-admin refused.
  const adminList = await worker.fetch(req(`/api/v1/admin/inventions/${draft.id}/media`, { token: 'admin-token' }), env);
  assert.equal((await adminList.json()).meta.total, 1);
  assert.equal((await worker.fetch(req(`/api/v1/admin/inventions/${draft.id}/media`, { token: 'awa-token' }), env)).status, 403);

  // Even after publication, the private document stays private.
  await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/submit`, { method: 'POST', token: 'awa-token' }), env);
  await worker.fetch(req(`/api/v1/admin/inventions/${draft.id}/approve`, { method: 'POST', token: 'admin-token' }), env);
  assert.equal((await worker.fetch(req(doc.url), env)).status, 404);
});

test('delete removes row and object; second delete is 404; invention delete cleans objects', async () => {
  const { env, sqlite, buckets } = await fixture();
  const draft = await createDraft(env);
  const image = await upload(env, draft.id);
  const doc = await upload(env, draft.id, { access: 'private', bytes: PDF, type: 'application/pdf', name: 'brevet.pdf' });
  const removed = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/media/${image.id}`, { method: 'DELETE', token: 'awa-token' }), env);
  assert.equal(removed.status, 200);
  assert.equal(buckets.public.size, 0);
  assert.equal((await worker.fetch(req(image.url, { token: 'awa-token' }), env)).status, 404);
  assert.equal((await worker.fetch(req(`/api/v1/my/inventions/${draft.id}/media/${image.id}`, { method: 'DELETE', token: 'awa-token' }), env)).status, 404);

  const deleted = await worker.fetch(req(`/api/v1/my/inventions/${draft.id}`, { method: 'DELETE', token: 'awa-token' }), env);
  assert.equal(deleted.status, 200);
  assert.equal(buckets.private.size, 0); // no orphan object
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM invention_media').get().n, 0);
  assert.ok(doc.id);
});

test('limits: 12 media per invention max and upload rate-limit per user', async () => {
  const { env, sqlite } = await fixture();
  const draft = await createDraft(env);
  // Seed 12 rows directly to reach the cap without tripping the rate-limit.
  const insert = sqlite.prepare(`INSERT INTO invention_media(id,invention_id,media_kind,access_level,bucket_name,object_key,uploaded_by)
    VALUES(? ,?,'image','public','inventafrik-staging-public',?,'inv-1')`);
  for (let i = 0; i < 12; i++) insert.run(`seed-${i}`, draft.id, `inventions/${draft.id}/seed-${i}.png`);
  const capped = await worker.fetch(uploadReq(draft.id), env);
  assert.equal(capped.status, 409);
  assert.equal((await capped.json()).error, 'media_limit_reached');

  const other = await createDraft(env, 'kofi-token');
  for (let i = 0; i < 8; i++) {
    const res = await worker.fetch(uploadReq(other.id, { token: 'kofi-token' }), env);
    assert.equal(res.status, 201);
  }
  const limited = await worker.fetch(uploadReq(other.id, { token: 'kofi-token' }), env);
  assert.equal(limited.status, 429);
});
