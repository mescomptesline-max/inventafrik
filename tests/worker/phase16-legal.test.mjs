import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../worker/index.js';

const ORIGIN = 'https://inventafrik-staging.cyberagonet.workers.dev';
const env = {};

test('legal and contact routes serve the app with strict CSP', async () => {
  for (const path of ['/conditions', '/terms', '/confidentialite', '/privacy',
    '/mentions-legales', '/legal-notice', '/contact']) {
    const res = await worker.fetch(new Request(`${ORIGIN}${path}`), env);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('content-type'), /text\/html/);
    const csp = res.headers.get('content-security-policy');
    assert.match(csp, /default-src 'none'/);
    assert.doesNotMatch(csp, /unsafe-inline/);
  }
  const post = await worker.fetch(new Request(`${ORIGIN}/contact`, { method: 'POST' }), env);
  assert.equal(post.status, 405);
});

test('legal content is honest, FR and EN, no invented contact detail', async () => {
  const html = await (await worker.fetch(new Request(`${ORIGIN}/conditions`), env)).text();
  for (const needle of [
    // Reused reference texts, completed for the real product.
    "Conditions d'utilisation", 'Terms of use',
    'Politique de confidentialité', 'Privacy policy',
    'Mentions légales', 'Legal notice',
    'approuvé manuellement par l\u2019administration avant la première connexion'.replace('\u2019', "'"),
    'manually approved by the administration before the first sign-in',
    'modérée avant publication', 'moderated before publication',
    'visibles de tous, sans connexion', 'visible to everyone, without signing in',
    "l'administration peut les lire pour la modération",
    'The administration can read them for moderation',
    "aucune coordonnée n'est partagée avant l'acceptation",
    'no contact details are shared before the inventor accepts',
    "L'administration n'a pas accès au contenu des messages",
    'The administration has no access to message content',
    'pas chiffrés de bout en bout', 'not end-to-end encrypted',
    "Aucun paiement en ligne n'est proposé actuellement",
    'No online payment is currently offered',
    'ne constitue pas, à elle seule, une protection juridique',
    'does not, by itself, constitute legal protection',
    'Les favoris sont privés', 'Favorites are private',
    // Contact: honest, no fake form, coordinates at launch.
    'seront publiées sur cette page au lancement',
    'will be published on this page at the platform launch',
    'Pas de formulaire pour le moment', 'No form for now',
    // Draft disclaimer kept from the reference texts.
    'à faire valider par un conseil juridique',
    'to be validated by legal counsel',
  ]) assert.ok(html.includes(needle), `legal page references: ${needle}`);
  // No invented coordinates, entity or domain presented as acquired.
  assert.doesNotMatch(html, /CI-PARADIZ|InventAfrik\.org/i);
  assert.doesNotMatch(html, /[\w.+-]+@[\w-]+\.[\w.]+/, 'no email address published');
  assert.doesNotMatch(html, /innerHTML/);
});

test('footer links and register acceptance checkbox are wired', async () => {
  const html = await (await worker.fetch(new Request(`${ORIGIN}/inscription`), env)).text();
  for (const needle of [
    '/conditions', '/confidentialite', '/mentions-legales', '/contact',
    'acceptTerms', "J'accepte les ", 'I accept the ',
    'Tu dois accepter les conditions', 'You must accept the terms',
    'footer-links',
  ]) assert.ok(html.includes(needle), `page references ${needle}`);
  const script = html.match(/<script nonce="[a-f0-9]+">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'inline script found');
  assert.doesNotThrow(() => new Function(script));
});
