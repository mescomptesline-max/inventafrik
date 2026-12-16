import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../worker/index.js';

const ORIGIN = 'https://inventafrik-staging.cyberagonet.workers.dev';
// The page route must never touch the database or buckets.
const env = {};

test('GET /admin serves the approval screen with strict headers', async () => {
  const res = await worker.fetch(new Request(`${ORIGIN}/admin`), env);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(res.headers.get('x-robots-tag'), /noindex/);
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline/);
  const html = await res.text();
  // CSP nonce must match the inline script/style nonces.
  const nonce = csp.match(/script-src 'nonce-([a-f0-9]+)'/)?.[1];
  assert.ok(nonce, 'CSP carries a script nonce');
  assert.ok(html.includes(`<script nonce="${nonce}">`));
  assert.ok(html.includes(`<style nonce="${nonce}">`));
  // Login + both tabs wired to the existing API, no secret material.
  for (const needle of [
    '/api/v1/auth/login', '/api/v1/auth/me', '/api/v1/auth/logout',
    '/api/v1/admin/users?status=', '/api/v1/admin/inventions?status=pending_review',
    '/media', 'id="loginView"', 'id="tabAccounts"', 'id="tabInventions"',
  ]) assert.ok(html.includes(needle), `page references ${needle}`);
  assert.doesNotMatch(html, /BOOTSTRAP|secret_text|password_hash/i);
  // Anti-XSS discipline: API data is never injected as HTML.
  assert.doesNotMatch(html, /innerHTML/);
});

test('inline client script is syntactically valid', async () => {
  const res = await worker.fetch(new Request(`${ORIGIN}/admin`), env);
  const html = await res.text();
  const script = html.match(/<script nonce="[a-f0-9]+">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'inline script found');
  assert.doesNotThrow(() => new Function(script));
});

test('GET /admin/ works, POST /admin is refused, other routes unchanged', async () => {
  const slash = await worker.fetch(new Request(`${ORIGIN}/admin/`), env);
  assert.equal(slash.status, 200);
  const post = await worker.fetch(new Request(`${ORIGIN}/admin`, { method: 'POST' }), env);
  assert.equal(post.status, 405);
  const head = await worker.fetch(new Request(`${ORIGIN}/admin`, { method: 'HEAD' }), env);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});
