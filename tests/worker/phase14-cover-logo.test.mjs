import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../worker/index.js';

const ORIGIN = 'https://inventafrik-staging.cyberagonet.workers.dev';

function catalogueEnv(rows) {
  const calls = [];
  const DB = {
    prepare(sql) {
      return {
        sql,
        bind(...params) { this.params = params; return this; },
        async first() {
          if (sql.includes('COUNT(*)')) return { total: rows.length };
          return null;
        },
        async all() { calls.push({ sql, params: this.params ?? [] }); return { results: rows }; },
      };
    },
  };
  return { env: { DB }, calls };
}

test('catalogue exposes first public photo as coverUrl, null without photo', async () => {
  const { env, calls } = catalogueEnv([
    { id: 'inv-1', slug: 'avec-photo', title: 'Avec photo', coverMediaId: 'media-1' },
    { id: 'inv-2', slug: 'sans-photo', title: 'Sans photo', coverMediaId: null },
  ]);
  const res = await worker.fetch(new Request(`${ORIGIN}/api/v1/inventions`), env);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data[0].coverUrl, '/api/v1/media/media-1/content');
  assert.equal(body.data[1].coverUrl, null);
  // Cover subquery is restricted to public images of the public bucket,
  // and the catalogue itself only ever lists published inventions, so an
  // unpublished invention's photo can never be exposed here.
  const sql = calls[0].sql;
  assert.match(sql, /publication_status = 'published'/);
  assert.match(sql, /access_level = 'public'/);
  assert.match(sql, /bucket_name = 'inventafrik-staging-public'/);
  assert.match(sql, /media_kind = 'image'/);
  assert.match(sql, /ORDER BY m\.created_at ASC, m\.id ASC LIMIT 1/);
});

test('brand logos are served as cached webp, HEAD empty, POST refused', async () => {
  for (const lang of ['fr', 'en']) {
    const res = await worker.fetch(new Request(`${ORIGIN}/brand/logo-${lang}.webp`), {});
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/webp');
    assert.match(res.headers.get('cache-control'), /max-age=604800/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'RIFF');
    assert.equal(String.fromCharCode(...bytes.slice(8, 12)), 'WEBP');
    assert.equal(Number(res.headers.get('content-length')), bytes.length);
  }
  const head = await worker.fetch(new Request(`${ORIGIN}/brand/logo-fr.webp`, { method: 'HEAD' }), {});
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const post = await worker.fetch(new Request(`${ORIGIN}/brand/logo-fr.webp`, { method: 'POST' }), {});
  assert.equal(post.status, 405);
  const other = await worker.fetch(new Request(`${ORIGIN}/brand/logo-de.webp`), {});
  assert.equal(other.status, 404);
});

test('public and admin headers use the logo with text fallback, CSP unchanged', async () => {
  for (const path of ['/', '/admin']) {
    const res = await worker.fetch(new Request(`${ORIGIN}${path}`), {});
    assert.equal(res.status, 200);
    const csp = res.headers.get('content-security-policy');
    assert.match(csp, /default-src 'none'/);
    assert.match(csp, /img-src 'self'/);
    assert.doesNotMatch(csp, /unsafe-inline/);
    const html = await res.text();
    assert.ok(html.includes('id="brandLogo"'), `${path} has logo img`);
    assert.ok(html.includes('id="brandText"'), `${path} keeps text fallback`);
    assert.ok(html.includes('/brand/logo-'), `${path} loads logo per language`);
    assert.doesNotMatch(html, /innerHTML/);
    // Detail photo framing: contained, capped height, any orientation.
    assert.match(html, /img\.photo\{[^}]*object-fit:contain/);
    assert.match(html, /img\.photo\{[^}]*max-height:520px/);
  }
  const home = await (await worker.fetch(new Request(`${ORIGIN}/`), {})).text();
  assert.match(home, /\.inv-cover\{[^}]*object-fit:cover/);
  assert.ok(home.includes('coverUrl'), 'catalogue card renders coverUrl');
});
