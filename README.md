# InventAfrik — Connecter les inventeurs africains ! / Connecting African Inventors!

Plateforme panafricaine reliant inventeurs, investisseurs, partenaires et administration.
Application full-stack **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 + Drizzle ORM + PostgreSQL**, bilingue FR/EN.

> **À lire en premier — écarts assumés avec le cahier des charges** (détails dans [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md))
>
> 1. **Cible technique.** Le projet source est encore en Next.js/PostgreSQL. Les ressources Cloudflare de staging ont depuis été inspectées en lecture seule. Le portage vers Workers/D1/R2 reste à faire : voir [`docs/CLOUDFLARE_MIGRATION_BLOCKERS.md`](docs/CLOUDFLARE_MIGRATION_BLOCKERS.md).
> 2. **Schéma existant (22 tables D1).** Il a été inspecté en lecture seule. Il diffère du modèle PostgreSQL Arena (28 tables) : ne lancez jamais `drizzle-kit push` sur la base D1 existante. Le mapping et les écarts sont consignés dans `docs/CLOUDFLARE_MIGRATION_BLOCKERS.md` and [`docs/D1_MAPPING_MATRIX.md`](docs/D1_MAPPING_MATRIX.md).
> 3. **Logos officiels.** Les versions françaises et anglaises validées sont intégrées dans `public/brand/logo-fr.webp` et `public/brand/logo-en.webp`. Le composant `Logo` choisit automatiquement la version selon la langue, sans dépendance au système de fichiers Node.
> 4. **Paiement.** Aucun prestataire n'est branché, aucune transaction n'est simulée (voir plus bas).
> 5. **Données de démonstration** : uniquement via `scripts/seed.ts demo` (refusé si `APP_ENV=production`), toutes marquées `is_demo` et signalées « Données de démonstration » dans l'interface.

## Fonctionnalités présentes dans le code source (rapport de tests Arena à revalider après reprise)

| Domaine | Contenu |
|---|---|
| Site public | Accueil (hero, mission, inventions récentes, domaines, pourquoi rejoindre, 3 espaces, fonctionnement, **chiffres clés réels**, CTA), catalogue + filtres + tri + pagination, fiche invention, annuaires inventeurs/investisseurs/partenaires, profils publics (opt-in), À propos, Contact, Confidentialité, Conditions, Actualités/opportunités, 404, erreurs, session expirée |
| Comptes | Inscription (inventeur / investisseur / partenaire sous validation), connexion, déconnexion, sessions serveur, changement de mot de passe, **rôle admin impossible à l'inscription** |
| Inventeur | Profil + avatar, CRUD inventions, galerie (images + vidéos YouTube/Vimeo), documents privés, étapes de maturité, besoins (financement/partenariat/licence/fabricant/distributeur/recherche), soumission/archivage, statistiques de consultation, manifestations d'intérêt reçues, propositions (accepter/refuser/examen), adhésion, vérifications |
| Investisseur / partenaire | Profil d'investissement ou de capacités, recherche avancée, favoris, manifestation d'intérêt, propositions structurées (7 types), messagerie |
| Messagerie | Conversations privées, pièces jointes **privées**, horodatage, accusés de lecture, recherche, notifications |
| Notifications | Centre de notifications lues/non lues, 14 types traduits, architecture à « dispatchers » (e-mail à brancher) |
| Vérification / PI | Demandes d'identité, organisation, invention, propriété intellectuelle ; documents privés ; workflow admin (examen, info demandée, validé, refusé) ; **badges uniquement après validation** ; avertissement PI partout |
| Administration | Tableau de bord (KPIs réels), utilisateurs / inventeurs / investisseurs / partenaires, inventions, modération, vérifications, adhésions, propositions (métadonnées uniquement), signalements + messages de contact, statistiques, journal d'audit, domaines, contenus, **traductions modifiables**, paramètres (règles d'accès configurables), confirmations avant actions sensibles |
| Adhésion / paiement | Adhésion inventeur 50 USD (configurable), dates, statuts, historique, référence de transaction, expiration + alertes (cron), **webhook signé HMAC + idempotent**, échec de paiement, octroi manuel admin tracé (sans fausse transaction), renouvellement auto **désactivé** |
| Sécurité | Argon2id, sessions HttpOnly/Secure/SameSite, contrôle d'origine (CSRF), limitation de débit en base, validation Zod, contrôle de propriété (IDOR → 404), contrôle de rôle à chaque requête, vérification des fichiers par *magic bytes*, CSP & en-têtes, CORS fermé, audit |

## Démarrage local

```bash
npm install
cp .env.example .env           # renseigner DATABASE_URL (jamais de secret dans git)
npx drizzle-kit push           # base locale/jetable UNIQUEMENT (ou appliquer drizzle/*.sql)
npx tsx scripts/seed.ts reference                     # domaines d'innovation
ADMIN_EMAIL=you@org.tld ADMIN_PASSWORD='…12+ car…' npx tsx scripts/seed.ts admin
DEMO_PASSWORD='…' npx tsx scripts/seed.ts demo        # optionnel, staging/test seulement
npm run dev                    # ou: npm run build && npm start
```

Variables d'environnement : voir [`.env.example`](.env.example) (aucune valeur secrète n'y figure).

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Connexion PostgreSQL |
| `APP_ENV` | `staging` / `production` / `test` (production : pas de seed démo, pages indexables) |
| `APP_URL` | URL publique (contrôle d'origine CSRF derrière un proxy) |
| `COOKIE_SECURE=false` | Uniquement pour tester en `http` hors localhost |
| `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR` | stockage local pour développement ; adaptateur R2 à finaliser |
| `PAYMENT_PROVIDER`, `PAYMENT_WEBHOOK_SECRET` | Laisser vides tant qu'un prestataire n'est pas validé |
| `CRON_SECRET` | Jeton Bearer de `POST /api/cron/membership` |

## Structure

```
src/
  app/
    (site)/            pages publiques (accueil, catalogue, annuaires, légal, login/register…)
    dashboard/         espaces inventeur / investisseur / partenaire
    admin/             administration (17 pages)
    api/               API JSON (voir docs/API.md)
    media/[...key]/    service du bucket PUBLIC uniquement
  components/          design system, formulaires (ApiForm), actions confirmées, messagerie, en-tête…
public/brand/          logos officiels FR/EN en WebP
  db/schema.ts         schéma Drizzle (28 tables, index, contraintes CHECK)
  lib/
    auth.ts password.ts rate-limit.ts   authentification, Argon2id, anti brute-force
    api.ts guards.ts validation.ts      enveloppe d'API (CSRF, rôles, erreurs), anti-IDOR, Zod
    storage.ts uploads.ts               stockage public/privé + vérification des fichiers
    catalog.ts messaging.ts services.ts requêtes métier, audit, notifications, règles d'adhésion
    payments.ts                         architecture de paiement (aucun prestataire actif)
    i18n/{fr,en,core,index}.ts          dictionnaires typés (parité FR/EN garantie à la compilation)
drizzle/               migrations SQL versionnées (0000_inventafrik_init.sql)
scripts/seed.ts        référence / admin / démo / purge démo
tests/                 unit/ (19) + integration/ (62)
docs/                  ARCHITECTURE, API, SECURITY, TEST_REPORT, CLOUDFLARE
```

## Internationalisation

FR/EN sur tout le site, l'espace utilisateur, l'administration, les erreurs d'API et les notifications (stockées sous forme `type + paramètres`, traduites à l'affichage → e-mails futurs dans la langue de l'utilisateur). La langue est mémorisée (cookie + compte). **Ajouter une langue** : créer `src/lib/i18n/xx.ts` typé `Record<DictKey,string>`, l'enregistrer dans `core.ts` et `LOCALES` (`constants.ts`) — le compilateur liste les clés manquantes. Les chaînes sont surchargeables depuis `/admin/translations`.

## Stockage des fichiers

* **Public** (`public` bucket) : images d'inventions, avatars → `/media/<clé>` (images uniquement, clés aléatoires, `nosniff`, cache immuable).
* **Privé** (`private` bucket) : documents techniques/PI, justificatifs de vérification, pièces jointes → **uniquement** via `GET /api/files/{document|verification|attachment}/{id}` (authentification + autorisation à chaque requête, clé jamais exposée, `Content-Disposition: attachment`, CSP `sandbox`).
* Types réels déterminés par signature binaire (JPEG, PNG, WebP, PDF, texte) ; tailles : images 5 Mo, documents 10 Mo.

## Adhésions & paiement

* Tarif (50 USD), obligation d'adhésion pour publier, délai d'alerte : **paramètres modifiables** dans `/admin/settings` ; par défaut l'adhésion n'est *pas* exigée (règle non inventée).
* `POST /api/membership` répond **501** tant qu'aucun adaptateur n'est enregistré dans `src/lib/payments.ts` ET configuré par variables d'environnement.
* Webhook `POST /api/webhooks/payments` : signature HMAC-SHA256 du corps brut (`x-inventafrik-signature`), comparaison à temps constant, idempotence `(provider, event_id)` en transaction, contrôle du montant ; désactivé (503) sans `PAYMENT_WEBHOOK_SECRET`.
* Renouvellement automatique : refusé (501) sans prestataire opérationnel ; exige un consentement explicite.
* Expiration/alertes : `POST /api/cron/membership` (Bearer `CRON_SECRET`) → Cron Trigger Cloudflare ou tout planificateur.

## Cloudflare (staging `inventafrik-staging`)

Voir [`docs/CLOUDFLARE.md`](docs/CLOUDFLARE.md) et [`docs/CLOUDFLARE_MIGRATION_BLOCKERS.md`](docs/CLOUDFLARE_MIGRATION_BLOCKERS.md). Le code n’est pas encore déployable sur Workers : l’adaptation du runtime, de Drizzle et du schéma D1 doit être validée avant tout déploiement staging.

## Tests

```bash
npx vitest run tests/unit                         # unitaires (aucun serveur requis)
# intégration : serveur de production + PostgreSQL réels
npm run build && PAYMENT_WEBHOOK_SECRET=… CRON_SECRET=… APP_ENV=test npx next start -p 3100 &
TEST_BASE_URL=http://127.0.0.1:3100 TEST_ADMIN_EMAIL=… TEST_ADMIN_PASSWORD=… TEST_WEBHOOK_SECRET=… npx vitest run tests/integration
```

Rapport des tests réellement exécutés : [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md). Rapport de sécurité : [`docs/SECURITY.md`](docs/SECURITY.md).

## Reste à faire / décisions attendues

1. Terminer le portage Workers/D1/R2 et les tests de compatibilité.
2. Finaliser le mapping exact entre le modèle Arena et les 22 tables D1 existantes.
4. Choisir et valider le **prestataire de paiement** (adaptateur + webhook + consentement de renouvellement).
5. Brancher l'**envoi d'e-mails** (dispatcher prévu dans `lib/services.ts`) et un **anti-bot** (Turnstile) sur inscription/contact.
6. Faire relire par un juriste les textes **confidentialité / conditions** (modifiables depuis `/admin/contents`).
7. Tests end-to-end navigateur (Playwright) et audit d'accessibilité sur appareils réels — non réalisés ici.
8. Reprise des vidéos : seuls les liens YouTube/Vimeo sont supportés (pas d'hébergement vidéo).

## D1 authentication and profiles (phase 4)

The Cloudflare Worker now contains D1-native registration, login, logout, session introspection and profile read/update routes in `worker/auth.js`. The additive migration `worker/0002_auth_profiles.sql` adds only `auth_sessions` and `auth_rate_limits`; it preserves all existing D1 tables and records. Public registration accepts inventor, investor and partner roles only. Newly registered accounts are pending until approved; there is no public admin registration. See `worker/README.md` for API contracts and remaining launch requirements.

## Déploiement contrôlé du Worker staging

Le script `scripts/deploy-worker-staging.mjs` publie exclusivement `inventafrik-staging` et réapplique explicitement ses bindings D1/R2, sa date de compatibilité et son observabilité. Il nécessite Node.js 22+ et un jeton Cloudflare limité à `Workers Scripts:Edit` sur le compte concerné.

PowerShell : définir temporairement `CLOUDFLARE_API_TOKEN` dans la session, extraire le ZIP, se placer à la racine du projet puis exécuter `node scripts/deploy-worker-staging.mjs`. Ne jamais enregistrer le jeton dans un fichier du projet ni dans Git.

Après déploiement, configurer séparément le secret Worker `INVENTAFRIK_BOOTSTRAP_SECRET` depuis Cloudflare Workers > inventafrik-staging > Settings > Variables and Secrets. Ne pas l'ajouter au dépôt, au frontend public ou au script de déploiement.
