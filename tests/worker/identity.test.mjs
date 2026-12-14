import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../worker/index.js';

const ORIGIN = 'https://inventafrik-staging.cyberagonet.workers.dev';

// --- Password hash helper mirroring worker/auth.js format -------------------
function b64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
  return `pbkdf2-sha256$100000$${b64url(salt)}$${b64url(new Uint8Array(bits))}`;
}
async function sha256Hex(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// --- In-memory fake D1 -------------------------------------------------------
// Pattern-matches exactly the SQL shapes used by worker/auth.js and
// worker/admin.js, and mutates state so transitions and session revocation
// are verified for real, not just by inspecting statements.
function makeDb() {
  const state = { users: [], roles: [], profiles: [], sessions: [], auditLogs: [], rateLimits: new Map(), failAudit: false };
  const rolePriority = { admin: 0, inventor: 1, investor: 2, partner: 3 };
  const rolesOf = (userId) => state.roles.filter((r) => r.user_id === userId).map((r) => r.role);

  function execute(sql, params) {
    const s = sql.replace(/\s+/g, ' ').trim();
    // currentUser()
    if (s.includes('FROM auth_sessions s JOIN users u')) {
      const [tokenHash, now] = params;
      const session = state.sessions.find((x) => x.id === tokenHash && x.expires_at > now);
      if (!session) return { first: null };
      const user = state.users.find((u) => u.id === session.user_id && u.account_status === 'active');
      if (!user) return { first: null };
      const roles = rolesOf(user.id).sort((a, b) => (rolePriority[a] ?? 9) - (rolePriority[b] ?? 9));
      if (!roles.length) return { first: null };
      const profile = state.profiles.find((p) => p.user_id === user.id);
      return { first: { id: user.id, email: user.email, name: user.display_name, status: user.account_status, locale: profile?.preferred_language ?? null, role: roles[0], lastSeenAt: session.last_seen_at } };
    }
    if (s.startsWith('UPDATE auth_sessions SET last_seen_at')) {
      const session = state.sessions.find((x) => x.id === params[1]);
      if (session) session.last_seen_at = params[0];
      return { changes: session ? 1 : 0 };
    }
    // rate limiting
    if (s.includes('FROM auth_rate_limits WHERE key_hash')) {
      const row = state.rateLimits.get(params[0]);
      return { first: row ? { attempts: row.attempts, windowStartedAt: row.window_started_at, blockedUntil: row.blocked_until } : null };
    }
    if (s.startsWith('INSERT INTO auth_rate_limits')) {
      state.rateLimits.set(params[0], { attempts: 1, window_started_at: params[1], blocked_until: null });
      return { changes: 1 };
    }
    if (s.startsWith('UPDATE auth_rate_limits')) {
      const row = state.rateLimits.get(params[2]);
      if (row) { row.attempts = params[0]; row.blocked_until = params[1]; }
      return { changes: row ? 1 : 0 };
    }
    // admin list
    if (s.includes('COUNT(*) AS total FROM users u')) {
      const filtered = s.includes('account_status = ?') ? state.users.filter((u) => u.account_status === params[0]) : state.users;
      return { first: { total: filtered.length } };
    }
    if (s.includes('GROUP_CONCAT(r.role) AS roles')) {
      const hasFilter = s.includes('account_status = ?');
      const [limit, offset] = params.slice(-2);
      const filtered = (hasFilter ? state.users.filter((u) => u.account_status === params[0]) : [...state.users])
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
      const results = filtered.slice(offset, offset + limit).map((u) => {
        const p = state.profiles.find((x) => x.user_id === u.id);
        return {
          id: u.id, email: u.email, name: u.display_name, status: u.account_status,
          createdAt: u.created_at ?? null, updatedAt: u.updated_at ?? null, lastLoginAt: u.last_login_at ?? null,
          countryCode: p?.country_code ?? null, city: p?.city ?? null, organization: p?.organization_name ?? null,
          roles: rolesOf(u.id).join(',') || null,
        };
      });
      return { all: { results } };
    }
    // target lookup / admin role check
    if (s.includes('SELECT id, account_status AS status FROM users WHERE id=?')) {
      const u = state.users.find((x) => x.id === params[0]);
      return { first: u ? { id: u.id, status: u.account_status } : null };
    }
    if (s.includes("FROM user_roles WHERE user_id=? AND role='admin'")) {
      return { first: rolesOf(params[0]).includes('admin') ? { found: 1 } : null };
    }
    // audit journal (worker/admin.js): conditional inserts, same batch as
    // the decision they record.
    if (s.startsWith('INSERT INTO audit_logs')) {
      if (state.failAudit) throw new Error('audit insert failed (simulated)');
      if (s.includes('json_object')) {
        // revoke-sessions: [id, actor, action, resourceId, status, userId, now, userId]
        const [id, actor, action, resourceId, status, userId, createdAt] = params;
        if (!state.users.some((u) => u.id === userId)) return { changes: 0 };
        const sessionsRevoked = state.sessions.filter((x) => x.user_id === userId).length;
        state.auditLogs.push({
          id, actor_user_id: actor, action, resource_type: 'user', resource_id: resourceId,
          metadata_json: JSON.stringify({ status, sessionsRevoked }), created_at: createdAt,
        });
        return { changes: 1 };
      }
      // transition: [id, actor, action, resourceId, metadataJson, now, userId, fromStatus]
      const [id, actor, action, resourceId, metadataJson, createdAt, userId, fromStatus] = params;
      if (!state.users.some((u) => u.id === userId && u.account_status === fromStatus)) return { changes: 0 };
      state.auditLogs.push({
        id, actor_user_id: actor, action, resource_type: 'user', resource_id: resourceId,
        metadata_json: metadataJson, created_at: createdAt,
      });
      return { changes: 1 };
    }
    // status transition (conditional)
    if (s.startsWith('UPDATE users SET account_status=?')) {
      const [to, now, id, from] = params;
      const u = state.users.find((x) => x.id === id && x.account_status === from);
      if (!u) return { changes: 0 };
      u.account_status = to; u.updated_at = now;
      return { changes: 1 };
    }
    // session revocation
    if (s.startsWith('DELETE FROM auth_sessions WHERE user_id=? AND id<>?')) {
      const before = state.sessions.length;
      state.sessions = state.sessions.filter((x) => !(x.user_id === params[0] && x.id !== params[1]));
      return { changes: before - state.sessions.length };
    }
    if (s.startsWith('DELETE FROM auth_sessions WHERE user_id=?')) {
      const before = state.sessions.length;
      state.sessions = state.sessions.filter((x) => x.user_id !== params[0]);
      return { changes: before - state.sessions.length };
    }
    if (s.startsWith('DELETE FROM auth_sessions WHERE id=?')) {
      const before = state.sessions.length;
      state.sessions = state.sessions.filter((x) => x.id !== params[0]);
      return { changes: before - state.sessions.length };
    }
    // password change
    if (s.includes('SELECT password_hash AS passwordHash FROM users WHERE id=?')) {
      const u = state.users.find((x) => x.id === params[0]);
      return { first: u ? { passwordHash: u.password_hash } : null };
    }
    if (s.startsWith('UPDATE users SET password_hash=?')) {
      const u = state.users.find((x) => x.id === params[2]);
      if (u) { u.password_hash = params[0]; u.updated_at = params[1]; }
      return { changes: u ? 1 : 0 };
    }
    // login / register lookups
    if (s.includes('password_hash AS passwordHash,display_name') && s.includes('email_normalized=?')) {
      const u = state.users.find((x) => x.email_normalized === params[0]);
      return { first: u ? { id: u.id, email: u.email, passwordHash: u.password_hash, name: u.display_name, status: u.account_status } : null };
    }
    if (s.includes('SELECT id FROM users WHERE email_normalized=?')) {
      const u = state.users.find((x) => x.email_normalized === params[0]);
      return { first: u ? { id: u.id } : null };
    }
    if (s.startsWith('SELECT role FROM user_roles WHERE user_id=?')) {
      const roles = rolesOf(params[0]).sort((a, b) => (rolePriority[a] ?? 9) - (rolePriority[b] ?? 9));
      return { first: roles.length ? { role: roles[0] } : null, all: { results: roles.map((role) => ({ role })) } };
    }
    if (s.startsWith('INSERT INTO users(')) {
      const [id, email, emailNormalized, passwordHash, name] = params;
      state.users.push({ id, email, email_normalized: emailNormalized, password_hash: passwordHash, display_name: name, account_status: 'pending', created_at: new Date().toISOString(), updated_at: null, last_login_at: null });
      return { changes: 1 };
    }
    if (s.startsWith('INSERT INTO user_roles')) { state.roles.push({ user_id: params[0], role: params[1] }); return { changes: 1 }; }
    if (s.startsWith('INSERT INTO profiles')) {
      state.profiles.push({ user_id: params[0], country_code: params[1], city: params[2], organization_name: params[3], preferred_language: params[6] });
      return { changes: 1 };
    }
    if (s.startsWith('INSERT INTO inventor_profiles') || s.startsWith('INSERT INTO investor_profiles') || s.startsWith('INSERT INTO partner_profiles')) return { changes: 1 };
    if (s.startsWith('INSERT INTO auth_sessions')) {
      state.sessions.push({ id: params[0], user_id: params[1], expires_at: params[2], last_seen_at: new Date().toISOString() });
      return { changes: 1 };
    }
    if (s.startsWith('UPDATE users SET last_login_at')) {
      const u = state.users.find((x) => x.id === params[2]);
      if (u) { u.last_login_at = params[0]; u.updated_at = params[1]; }
      return { changes: u ? 1 : 0 };
    }
    throw new Error(`Unmocked SQL: ${s}`);
  }

  const DB = {
    prepare(sql) {
      return {
        sql, params: [],
        bind(...params) { this.params = params; return this; },
        async first() { return execute(sql, this.params).first ?? null; },
        async all() { return execute(sql, this.params).all ?? { results: [] }; },
        async run() { const r = execute(sql, this.params); return { success: true, meta: { changes: r.changes ?? 0 } }; },
      };
    },
    async batch(items) {
      // Emulate D1 batch atomicity: on any failure, roll state back so a
      // decision and its audit row really succeed or fail together.
      const snapshot = structuredClone({ ...state, rateLimits: [...state.rateLimits] });
      try {
        return items.map((item) => {
          const r = execute(item.sql, item.params);
          return { success: true, meta: { changes: r.changes ?? 0 } };
        });
      } catch (error) {
        Object.assign(state, snapshot, { rateLimits: new Map(snapshot.rateLimits) });
        throw error;
      }
    },
  };
  return { DB, state };
}

async function seedUser(state, { id, email, name, role, status, password }) {
  state.users.push({
    id, email, email_normalized: email, display_name: name, account_status: status,
    password_hash: await hashPassword(password),
    created_at: '2026-12-14T00:00:00.000Z', updated_at: null, last_login_at: null,
  });
  state.roles.push({ user_id: id, role });
  state.profiles.push({ user_id: id, country_code: 'CI', city: 'Abidjan', organization_name: null, preferred_language: 'fr' });
}
async function seedSession(state, userId, token) {
  state.sessions.push({
    id: await sha256Hex(token), user_id: userId,
    expires_at: new Date(Date.now() + 86400000).toISOString(),
    last_seen_at: new Date().toISOString(),
  });
}
function req(path, { method = 'GET', token, body } = {}) {
  const headers = { origin: ORIGIN, 'content-type': 'application/json' };
  if (token) headers.cookie = `ia_session=${token}`;
  return new Request(`${ORIGIN}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
}

async function fixture() {
  const { DB, state } = makeDb();
  await seedUser(state, { id: 'admin-1', email: 'admin@example.org', name: 'Admin', role: 'admin', status: 'active', password: 'AdminPassword123' });
  await seedUser(state, { id: 'user-pending', email: 'awa@example.org', name: 'Awa', role: 'inventor', status: 'pending', password: 'AwaPassword123' });
  await seedUser(state, { id: 'user-active', email: 'kofi@example.org', name: 'Kofi', role: 'investor', status: 'active', password: 'KofiPassword123' });
  await seedSession(state, 'admin-1', 'admin-token');
  await seedSession(state, 'user-active', 'kofi-token');
  return { env: { DB }, state };
}

test('admin endpoints refuse anonymous and non-admin access', async () => {
  const { env } = await fixture();
  const anon = await worker.fetch(req('/api/v1/admin/users'), env);
  assert.equal(anon.status, 401);
  const anonAction = await worker.fetch(req('/api/v1/admin/users/user-pending/approve', { method: 'POST' }), env);
  assert.equal(anonAction.status, 401);
  const nonAdmin = await worker.fetch(req('/api/v1/admin/users', { token: 'kofi-token' }), env);
  assert.equal(nonAdmin.status, 403);
  assert.equal((await nonAdmin.json()).error, 'admin_required');
});

test('admin lists pending accounts by default, without credential fields', async () => {
  const { env } = await fixture();
  const res = await worker.fetch(req('/api/v1/admin/users', { token: 'admin-token' }), env);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.meta.total, 1);
  assert.equal(body.data[0].id, 'user-pending');
  assert.deepEqual(body.data[0].roles, ['inventor']);
  assert.equal('password_hash' in body.data[0], false);
  assert.equal('passwordHash' in body.data[0], false);
  const all = await worker.fetch(req('/api/v1/admin/users?status=all&limit=999', { token: 'admin-token' }), env);
  const allBody = await all.json();
  assert.equal(allBody.meta.total, 3);
  assert.equal(allBody.meta.limit, 100);
  const bad = await worker.fetch(req('/api/v1/admin/users?status=bogus', { token: 'admin-token' }), env);
  assert.equal(bad.status, 400);
});

test('approval activates a pending account and login then succeeds', async () => {
  const { env, state } = await fixture();
  const denied = await worker.fetch(req('/api/v1/auth/login', { method: 'POST', body: { email: 'awa@example.org', password: 'AwaPassword123' } }), env);
  assert.equal(denied.status, 403);
  const approve = await worker.fetch(req('/api/v1/admin/users/user-pending/approve', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(approve.status, 200);
  assert.equal(state.users.find((u) => u.id === 'user-pending').account_status, 'active');
  assert.equal(state.auditLogs.length, 1);
  assert.equal(state.auditLogs[0].actor_user_id, 'admin-1');
  assert.equal(state.auditLogs[0].action, 'user.approve');
  assert.equal(state.auditLogs[0].resource_type, 'user');
  assert.equal(state.auditLogs[0].resource_id, 'user-pending');
  assert.deepEqual(JSON.parse(state.auditLogs[0].metadata_json), { from: 'pending', to: 'active' });
  assert.ok(state.auditLogs[0].id);
  assert.ok(state.auditLogs[0].created_at);
  const login = await worker.fetch(req('/api/v1/auth/login', { method: 'POST', body: { email: 'awa@example.org', password: 'AwaPassword123' } }), env);
  assert.equal(login.status, 200);
  assert.match(login.headers.get('set-cookie') ?? '', /ia_session=/);
});

test('rejection marks a pending account rejected and login stays refused', async () => {
  const { env, state } = await fixture();
  const res = await worker.fetch(req('/api/v1/admin/users/user-pending/reject', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(res.status, 200);
  assert.equal(state.users.find((u) => u.id === 'user-pending').account_status, 'rejected');
  assert.deepEqual(state.auditLogs.map((a) => a.action), ['user.reject']);
  assert.deepEqual(JSON.parse(state.auditLogs[0].metadata_json), { from: 'pending', to: 'rejected' });
  const login = await worker.fetch(req('/api/v1/auth/login', { method: 'POST', body: { email: 'awa@example.org', password: 'AwaPassword123' } }), env);
  assert.equal(login.status, 403);
});

test('suspension revokes sessions, reactivation restores access', async () => {
  const { env, state } = await fixture();
  const suspend = await worker.fetch(req('/api/v1/admin/users/user-active/suspend', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(suspend.status, 200);
  assert.equal(state.users.find((u) => u.id === 'user-active').account_status, 'suspended');
  assert.equal(state.sessions.some((s) => s.user_id === 'user-active'), false);
  const me = await worker.fetch(req('/api/v1/auth/me', { token: 'kofi-token' }), env);
  assert.equal(me.status, 401);
  const reactivate = await worker.fetch(req('/api/v1/admin/users/user-active/reactivate', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(reactivate.status, 200);
  const login = await worker.fetch(req('/api/v1/auth/login', { method: 'POST', body: { email: 'kofi@example.org', password: 'KofiPassword123' } }), env);
  assert.equal(login.status, 200);
  assert.deepEqual(state.auditLogs.map((a) => a.action), ['user.suspend', 'user.reactivate']);
  assert.deepEqual(JSON.parse(state.auditLogs[0].metadata_json), { from: 'active', to: 'suspended' });
  assert.deepEqual(JSON.parse(state.auditLogs[1].metadata_json), { from: 'suspended', to: 'active' });
});

test('admin cannot suspend or reject their own account, nor another admin', async () => {
  const { env, state } = await fixture();
  await seedUser(state, { id: 'admin-2', email: 'admin2@example.org', name: 'Admin2', role: 'admin', status: 'active', password: 'Admin2Password123' });
  const self = await worker.fetch(req('/api/v1/admin/users/admin-1/suspend', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(self.status, 403);
  assert.equal((await self.json()).error, 'cannot_act_on_own_account');
  const other = await worker.fetch(req('/api/v1/admin/users/admin-2/suspend', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(other.status, 403);
  assert.equal((await other.json()).error, 'admin_account_protected');
  assert.equal(state.users.find((u) => u.id === 'admin-1').account_status, 'active');
});

test('invalid transitions return 409 and unknown users 404', async () => {
  const { env, state } = await fixture();
  const approveActive = await worker.fetch(req('/api/v1/admin/users/user-active/approve', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(approveActive.status, 409);
  const suspendPending = await worker.fetch(req('/api/v1/admin/users/user-pending/suspend', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(suspendPending.status, 409);
  const missing = await worker.fetch(req('/api/v1/admin/users/nope-404/approve', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(missing.status, 404);
  // Failed decisions leave no journal entry.
  assert.equal(state.auditLogs.length, 0);
});

test('revoke-sessions deletes every session of the target user', async () => {
  const { env, state } = await fixture();
  await seedSession(state, 'user-active', 'kofi-token-2');
  const res = await worker.fetch(req('/api/v1/admin/users/user-active/revoke-sessions', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).data.sessionsRevoked, 2);
  assert.equal(state.sessions.some((s) => s.user_id === 'user-active'), false);
  assert.equal(state.users.find((u) => u.id === 'user-active').account_status, 'active');
  assert.deepEqual(state.auditLogs.map((x) => x.action), ['user.revoke_sessions']);
  assert.equal(state.auditLogs[0].actor_user_id, 'admin-1');
  assert.equal(state.auditLogs[0].resource_id, 'user-active');
  assert.deepEqual(JSON.parse(state.auditLogs[0].metadata_json), { status: 'active', sessionsRevoked: 2 });
});

test('password change verifies current password and revokes other sessions only', async () => {
  const { env, state } = await fixture();
  await seedSession(state, 'user-active', 'kofi-token-2');
  const wrong = await worker.fetch(req('/api/v1/auth/password', {
    method: 'POST', token: 'kofi-token',
    body: { currentPassword: 'WrongPassword123', newPassword: 'NewPassword456' },
  }), env);
  assert.equal(wrong.status, 401);
  const weak = await worker.fetch(req('/api/v1/auth/password', {
    method: 'POST', token: 'kofi-token',
    body: { currentPassword: 'KofiPassword123', newPassword: 'weak' },
  }), env);
  assert.equal(weak.status, 400);
  const ok = await worker.fetch(req('/api/v1/auth/password', {
    method: 'POST', token: 'kofi-token',
    body: { currentPassword: 'KofiPassword123', newPassword: 'NewPassword456' },
  }), env);
  assert.equal(ok.status, 200);
  const remaining = state.sessions.filter((s) => s.user_id === 'user-active');
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, await sha256Hex('kofi-token'));
  const oldLogin = await worker.fetch(req('/api/v1/auth/login', { method: 'POST', body: { email: 'kofi@example.org', password: 'KofiPassword123' } }), env);
  assert.equal(oldLogin.status, 401);
  const newLogin = await worker.fetch(req('/api/v1/auth/login', { method: 'POST', body: { email: 'kofi@example.org', password: 'NewPassword456' } }), env);
  assert.equal(newLogin.status, 200);
});

test('password change requires a session', async () => {
  const { env } = await fixture();
  const res = await worker.fetch(req('/api/v1/auth/password', {
    method: 'POST', body: { currentPassword: 'KofiPassword123', newPassword: 'NewPassword456' },
  }), env);
  assert.equal(res.status, 401);
});

test('audit failure rolls the decision back (same batch)', async () => {
  const { env, state } = await fixture();
  state.failAudit = true;
  const approve = await worker.fetch(req('/api/v1/admin/users/user-pending/approve', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(approve.status, 500);
  assert.equal(state.users.find((u) => u.id === 'user-pending').account_status, 'pending');
  assert.equal(state.auditLogs.length, 0);
  const revoke = await worker.fetch(req('/api/v1/admin/users/user-active/revoke-sessions', { method: 'POST', token: 'admin-token' }), env);
  assert.equal(revoke.status, 500);
  assert.equal(state.sessions.some((s) => s.user_id === 'user-active'), true);
  assert.equal(state.auditLogs.length, 0);
});
