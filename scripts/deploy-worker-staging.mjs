/**
 * Controlled deployment of InventAfrik Worker to the staging script only.
 * Requires CLOUDFLARE_API_TOKEN with Workers Scripts:Edit permission.
 * This script never touches production or other Workers.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const ACCOUNT_ID = '9d137f58e210f7c3a5935ffc3f5d8ffe';
const SCRIPT_NAME = 'inventafrik-staging';
const API = 'https://api.cloudflare.com/client/v4';
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!token) throw new Error('CLOUDFLARE_API_TOKEN is required. Do not put it in source control.');

const root = process.cwd();
// Every module imported by worker/index.js must be uploaded, otherwise
// Cloudflare rejects the Worker or serves a broken bundle.
const MODULES = [
  'worker/index.js',
  'worker/auth.js',
  'worker/admin.js',
  'worker/inventions.js',
  'worker/media.js',
  'worker/admin-page.js',
  'worker/public-page.js',
  'worker/brand.js',
  'worker/connections.js',
];
const moduleSources = await Promise.all(
  MODULES.map(async (name) => [name, await readFile(resolve(root, name))]),
);

const metadata = {
  main_module: 'worker/index.js',
  compatibility_date: '2026-12-08',
  compatibility_flags: [],
  tags: ['inventafrik', 'environment:staging'],
  observability: {
    enabled: true,
    head_sampling_rate: 1,
    logs: { enabled: true, head_sampling_rate: 1, persist: true, invocation_logs: true },
    traces: { enabled: true, persist: true, head_sampling_rate: 1 }
  },
  keep_bindings: ['secret_text'],
  bindings: [
    { type: 'd1', name: 'DB', id: 'a833f7c1-a801-4dd7-b983-89914562c726' },
    { type: 'r2_bucket', name: 'PUBLIC_MEDIA', bucket_name: 'inventafrik-staging-public' },
    { type: 'r2_bucket', name: 'PRIVATE_DOCUMENTS', bucket_name: 'inventafrik-staging-private' }
  ]
};

const form = new FormData();
form.set('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
for (const [name, source] of moduleSources) {
  form.set(name, new Blob([source], { type: 'application/javascript+module' }), name);
}

const response = await fetch(`${API}/accounts/${ACCOUNT_ID}/workers/scripts/${SCRIPT_NAME}`, {
  method: 'PUT',
  headers: { Authorization: `Bearer ${token}` },
  body: form
});
const payload = await response.json().catch(() => ({}));
if (!response.ok || payload.success === false) {
  throw new Error(`Cloudflare deployment failed (${response.status}): ${JSON.stringify(payload.errors ?? payload)}`);
}
console.log(JSON.stringify({
  deployed: true,
  script: SCRIPT_NAME,
  environment: 'staging',
  compatibility_date: metadata.compatibility_date,
  bindings: metadata.bindings.map(binding => binding.name),
  modules: MODULES,
  observability: metadata.observability.enabled,
  result: payload.result?.id ?? payload.result?.etag ?? 'accepted'
}, null, 2));
