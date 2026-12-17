import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../worker/index.js';

const ORIGIN = 'https://inventafrik-staging.cyberagonet.workers.dev';
// The page routes must never touch the database or buckets.
const env = {};

test('GET / serves the public interface with strict headers', async () => {
  const res = await worker.fetch(new Request(`${ORIGIN}/`), env);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(res.headers.get('x-robots-tag'), /noindex/);
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline/);
  const html = await res.text();
  const nonce = csp.match(/script-src 'nonce-([a-f0-9]+)'/)?.[1];
  assert.ok(nonce, 'CSP carries a script nonce');
  assert.ok(html.includes(`<script nonce="${nonce}">`));
  assert.ok(html.includes(`<style nonce="${nonce}">`));
  // Wired to the existing API only, no secret material.
  for (const needle of [
    '/api/v1/inventions', '/api/v1/domains', '/api/v1/auth/register',
    '/api/v1/auth/login', '/api/v1/auth/logout', '/api/v1/auth/me',
    '/api/v1/profile', '/api/v1/my/inventions', '/media',
    '/api/v1/media/', '/admin',
  ]) assert.ok(html.includes(needle), `page references ${needle}`);
  assert.doesNotMatch(html, /BOOTSTRAP|secret_text|password_hash/i);
  // Anti-XSS discipline: API data is never injected as HTML.
  assert.doesNotMatch(html, /innerHTML/);
  // Mandatory honesty: manual approval + publication warnings, FR and EN.
  assert.match(html, /approuvé manuellement/);
  assert.match(html, /manually approved/);
  assert.match(html, /description complète et les photos publiques seront visibles de tous/);
  assert.match(html, /full description and public photos will be visible to everyone/);
  assert.match(html, /documents privés restent invisibles du public, mais l'administration peut les lire/);
  // Phase 13 homepage: domains, how it works, honest trust points, FR and EN.
  for (const needle of [
    'Explorer par domaine', 'Explore by domain',
    'Comment ça marche', 'How it works',
    "Ton invention mérite d'être vue.", 'Your invention deserves to be seen.',
    'Documents privés protégés', 'Protected private documents',
    'Inventions modérées avant publication', 'Inventions moderated before publication',
  ]) assert.ok(html.includes(needle), `homepage references ${needle}`);
  assert.match(html, /Private documents stay hidden from the public, but the administration can read them/);
});

test('inline client script is syntactically valid', async () => {
  const res = await worker.fetch(new Request(`${ORIGIN}/`), env);
  const html = await res.text();
  const script = html.match(/<script nonce="[a-f0-9]+">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'inline script found');
  assert.doesNotThrow(() => new Function(script));
});

test('entry routes serve the app, POST refused, HEAD empty, unknown route unchanged', async () => {
  for (const path of ['/inscription', '/connexion', '/mon-espace']) {
    const res = await worker.fetch(new Request(`${ORIGIN}${path}`), env);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('content-type'), /text\/html/);
  }
  const post = await worker.fetch(new Request(`${ORIGIN}/`, { method: 'POST' }), env);
  assert.equal(post.status, 405);
  const head = await worker.fetch(new Request(`${ORIGIN}/`), env);
  assert.equal(head.status, 200);
  const headRes = await worker.fetch(new Request(`${ORIGIN}/`, { method: 'HEAD' }), env);
  assert.equal(headRes.status, 200);
  assert.equal(await headRes.text(), '');
  // /admin still served by its own page, unknown paths still 404 JSON.
  const admin = await worker.fetch(new Request(`${ORIGIN}/admin`), env);
  assert.equal(admin.status, 200);
  assert.match(await admin.text(), /Administration/);
  const unknown = await worker.fetch(new Request(`${ORIGIN}/page-inconnue`), env);
  assert.equal(unknown.status, 404);
});
