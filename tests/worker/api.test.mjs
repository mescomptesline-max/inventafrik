import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../worker/index.js';

function mockEnv() {
  const calls = [];
  const DB = {
    prepare(sql) {
      return {
        sql,
        bind(...params) { this.params = params; return this; },
        async first() {
          if (sql.includes('SELECT 1')) return { ok: 1 };
          if (sql.includes('COUNT(*)')) return { total: 0 };
          return null;
        },
        async all() { calls.push({ sql, params: this.params ?? [] }); return { results: [] }; },
      };
    },
  };
  return { env: { DB }, calls };
}

test('health confirms D1 connectivity', async () => {
  const { env } = mockEnv();
  const res = await worker.fetch(new Request('https://staging.test/health'), env);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, service: 'inventafrik-api', environment: 'staging', database: 'connected' });
});

test('catalogue is public and paginated with bounded limit', async () => {
  const { env, calls } = mockEnv();
  const res = await worker.fetch(new Request('https://staging.test/api/v1/inventions?page=2&limit=999'), env);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.meta.page, 2);
  assert.equal(body.meta.limit, 48);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /publication_status = 'published'/);
});

test('private methods are rejected', async () => {
  const { env } = mockEnv();
  const res = await worker.fetch(new Request('https://staging.test/api/v1/inventions', { method: 'POST' }), env);
  assert.equal(res.status, 405);
});

test('unknown routes return 404', async () => {
  const { env } = mockEnv();
  const res = await worker.fetch(new Request('https://staging.test/private/documents'), env);
  assert.equal(res.status, 404);
});

test('auth endpoints reject methods and unauthenticated profile access', async () => {
  const { env } = mockEnv();
  const login = await worker.fetch(new Request('https://staging.test/api/v1/auth/login', { method: 'GET' }), env);
  assert.equal(login.status, 405);
  const profile = await worker.fetch(new Request('https://staging.test/api/v1/profile'), env);
  assert.equal(profile.status, 401);
});

test('registration requires same-origin and valid account role', async () => {
  const { env } = mockEnv();
  const res = await worker.fetch(new Request('https://staging.test/api/v1/auth/register', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
    body: JSON.stringify({ name: 'Test', email: 'test@example.com', password: 'Password12345', role: 'admin' }),
  }), env);
  assert.equal(res.status, 403);
});
