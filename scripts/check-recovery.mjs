import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const required = [
  'public/brand/logo-fr.webp',
  'public/brand/logo-en.webp',
  'src/components/Logo.tsx',
  'docs/CLOUDFLARE_MIGRATION_BLOCKERS.md',
  'docs/RECOVERY_PLAN.md',
];
for (const file of required) await access(path.join(root, file));
if (!pkg.dependencies?.next || !pkg.dependencies?.react || !pkg.dependencies?.['drizzle-orm']) {
  throw new Error('Core application dependencies are missing from package.json');
}
const logo = await readFile(path.join(root, 'src/components/Logo.tsx'), 'utf8');
if (!logo.includes('/brand/logo-fr.webp') || !logo.includes('/brand/logo-en.webp')) {
  throw new Error('Bilingual official logo references are incomplete');
}
async function countFiles(dir) {
  let count = 0;
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    count += item.isDirectory() ? await countFiles(full) : 1;
  }
  return count;
}
const routes = await countFiles(path.join(root, 'src/app'));
console.log(JSON.stringify({ ok: true, packageName: pkg.name, appFiles: routes, requiredAssets: required.slice(0, 2), checks: ['package.json parses', 'required recovery files exist', 'bilingual logo references exist', 'core dependencies declared'] }, null, 2));
