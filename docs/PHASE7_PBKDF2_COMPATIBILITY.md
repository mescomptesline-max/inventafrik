# Phase 7 — Cloudflare WebCrypto PBKDF2 compatibility

## Correction applied

Cloudflare Workers rejected the previous PBKDF2-HMAC-SHA256 iteration count of 310,000 with the runtime error:

`Pbkdf2 failed: iteration counts above 100000 are not supported (requested 310000).`

The staging Worker now uses 100,000 iterations, the highest count accepted by the deployed runtime. Password verification rejects stored PBKDF2 parameters above that runtime ceiling. This is a compatibility correction, not a claim that 100,000 iterations meets OWASP's current PBKDF2-HMAC-SHA256 recommendation. Before production launch, evaluate a dedicated Argon2id or scrypt implementation compatible with Workers, or another appropriately benchmarked password-hashing approach.

## Verification

- Local WebCrypto check: correct password accepted; incorrect password rejected.
- Syntax check: `node --check worker/auth.js`.
- Cloudflare staging source confirmed `PBKDF2_ITERATIONS = 100000`.
- Cloudflare staging deployment confirmed at 100%.
- `INVENTAFRIK_BOOTSTRAP_SECRET` preserved across the code update.
- D1 counts remained `users = 0`, `admins = 0`, `sessions = 0`.

## Deployment script correction

The multipart upload now uses filenames matching `metadata.main_module` (`worker/index.js` and `worker/auth.js`). It also sets `keep_bindings: ['secret_text']` so existing secret bindings survive a script source update.

## Scope

This update applies only to the `inventafrik-staging` Worker. It does not modify any other Cloudflare project or production resource.
