# Rapport de sécurité

Chaque contrôle ci-dessous renvoie au test qui le vérifie (`tests/unit/core.test.ts` = U, `tests/integration/api.test.ts` = I). Voir `TEST_REPORT.md` pour l'exécution réelle.

| Exigence | Implémentation | Vérifié par |
|---|---|---|
| Hachage des mots de passe | Argon2id (m=19 MiB, t=2, p=1) via `@node-rs/argon2` ; jamais stocké en clair ; vérification à temps équivalent si compte inconnu | U « password hashing » |
| Politique de mot de passe | 12+ caractères, lettres + chiffres | U, I « refuse… mots de passe faibles » |
| Sessions | Jeton 256 bits aléatoire, **seul son SHA-256 est stocké**, expiration 14 j, destruction serveur à la déconnexion / suspension / changement de rôle / changement de mot de passe | I « logout invalidates… », « suspension… », « role changes… » |
| Cookies | `HttpOnly`, `Secure` (production), `SameSite=Lax`, chemin `/` | I « registers, logs in… cookie » |
| CSRF | SameSite + contrôle `Origin`/`Sec-Fetch-Site` sur toute méthode non sûre ; requêtes avec cookie sans Origin refusées | I « rejects cross-origin… » |
| Injection SQL | Drizzle (requêtes paramétrées) ; `LIKE` échappé ; ids validés (UUID) | I « SQL-injection style input » |
| Validation serveur | Zod sur toutes les entrées ; champs inconnus ignorés (pas de mass-assignment) | U validation, I « mass » |
| Rôles / permissions | `authRoute(roles)` vérifie session **et** rôle à chaque requête ; pages protégées par `requireUser(roles)` | I « role-based access control » |
| Élévation de privilèges | Rôle `admin` impossible à l'inscription ; seul un admin change un rôle (session révoquée) ; profil API ignore `role` | U, I |
| Brute force | Compteur en base : 5/15 min (compte+IP), 40/15 min (IP), blocage puis `429` même avec le bon mot de passe | I « blocks brute force » |
| IDOR | Identité tirée de la session ; ressource d'autrui → **404** ; propositions limitées aux 2 parties ; conversations aux participants (admin exclu) | I « IDOR protection », « messaging » |
| Fichiers | Type réel par *magic bytes* (le MIME client est ignoré), listes blanches, tailles max, nom assaini, clés aléatoires, anti-traversée | U « upload verification », « storage keys » ; I « media » |
| Fichiers privés | Bucket privé, jamais servi directement ; passerelle `/api/files` ; `attachment`, `nosniff`, CSP `sandbox` ; accès admin journalisé | I « stores confidential documents privately » |
| Badges | « Vérifié »/« PI » dérivés **uniquement** de vérifications `approved` | I « verification & badges » |
| Journalisation | `audit_logs` : auth, actions admin, accès fichiers, webhooks | I « role changes… audited », « file.admin_access » |
| En-têtes | CSP (self + YouTube-nocookie/Vimeo), HSTS (prod), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP ; `X-Powered-By` retiré | I « sends security headers » |
| CORS | Fermé : aucun `Access-Control-Allow-*` émis | I « no CORS allowance » |
| Webhook paiement | HMAC-SHA256 sur corps brut, comparaison `timingSafeEqual`, idempotence unique `(provider,event_id)`, contrôle du montant | U signature, I webhook |
| Secrets | Variables d'environnement uniquement ; `.env` ignoré par git ; rien côté client | revue de code |

## Risques résiduels / non couverts (à traiter avant production)
1. **Énumération d'e-mails** à l'inscription (`409 email_taken`) — compromis UX ; ajouter Turnstile + e-mail de confirmation.
2. **Pas de vérification d'e-mail ni de MFA** ; pas de réinitialisation de mot de passe par e-mail (nécessite un fournisseur d'e-mails).
3. **CSP** autorise `'unsafe-inline'` pour scripts/styles (exigé par le rendu Next sans nonce) — migrer vers des nonces.
4. **Rate-limit par IP** : fiable derrière Cloudflare (`cf-connecting-ip`) ; derrière un autre proxy, vérifier la confiance accordée à `X-Forwarded-For`.
5. **Antivirus** sur les fichiers non réalisé (contrôle de type/taille uniquement).
6. **Images publiques non re-encodées** (métadonnées EXIF conservées).
7. Audit de dépendances : `npm audit` signale des vulnérabilités transitives d'outillage (non analysées en détail ici).
8. Tests de charge, pentest externe et revue RGPD : non réalisés.
