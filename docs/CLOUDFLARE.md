# Raccordement Cloudflare — InventAfrik staging

Ressources existantes inspectées en lecture seule le 8 décembre 2026 :

- Worker : `inventafrik-staging`
- URL : `https://inventafrik-staging.cyberagonet.workers.dev`
- D1 : `inventafrik-staging` (`a833f7c1-a801-4dd7-b983-89914562c726`)
- R2 public : `inventafrik-staging-public`
- R2 privé : `inventafrik-staging-private`
- Bindings existants : `DB`, `PUBLIC_MEDIA`, `PRIVATE_DOCUMENTS`

> **Protection du périmètre :** uniquement InventAfrik staging. Ne jamais toucher aux ressources ADS CANANN, Agrichain Global, AssoGes ou à une production. Ne jamais réinitialiser D1 ni lancer `drizzle-kit push` sur D1.

## 1. Hébergement Next.js

Cloudflare recommande désormais **vinext** pour migrer les applications Next.js vers Workers. La migration vinext est non destructive : elle conserve les dossiers `app/`, `public/` et `next.config.*`, et permet de tester les scripts `*:vinext` en parallèle du démarrage Next.js existant. vinext est encore en bêta : exécuter son scanner de compatibilité et tester les parcours critiques avant tout déploiement.

Documentation officielle :
- https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- https://vinext.dev/docs/getting-started/migrating

L'installation des dépendances n'a pas pu être réalisée dans cet environnement : le DNS de `registry.npmjs.org` n'est pas résolu. Aucune configuration vinext n'est déclarée comme fonctionnelle à ce stade.

## 2. Écarts runtime / base / stockage

| Élément | Source actuelle | Cible Cloudflare | État |
|---|---|---|---|
| Application | Next.js 16 sur Node | vinext + Workers | À migrer et tester |
| Base | PostgreSQL (`pg`, `drizzle-orm/node-postgres`) | D1 (`DB`) + Drizzle SQLite ou requêtes D1 | Non raccordé |
| Schéma | 28 tables PostgreSQL | D1 existant : 22 tables SQLite avec noms et colonnes différents | Mapping requis |
| Fichiers | filesystem Node ; R2 stub | `PUBLIC_MEDIA` et `PRIVATE_DOCUMENTS` | Non raccordé |
| Mots de passe | Argon2 natif `@node-rs/argon2` | solution compatible Workers + stratégie de migration des hashes | Non raccordé |
| Logos | filesystem Node (ancien composant) | fichiers statiques WebP | Corrigé dans cette reprise |

## 3. D1 existant : tables relevées

`audit_logs`, `conversation_members`, `conversations`, `expressions_of_interest`, `favorites`, `invention_domains`, `invention_media`, `invention_needs`, `inventions`, `inventor_profiles`, `investor_profiles`, `ip_protection_records`, `messages`, `moderation_actions`, `partner_profiles`, `profiles`, `proposals`, `schema_migrations`, `subscriptions`, `user_roles`, `users`, `verification_requests`.

Les tables applicatives étaient vides lors de la lecture des compteurs ; `schema_migrations` contenait une ligne. Cette observation ne vaut que pour l'instant du contrôle.

Les différences de colonnes sont importantes : le D1 existant sépare les rôles et profils, tandis que le modèle Arena stocke un rôle dans `users` et fusionne plusieurs informations dans `profiles`. D'autres exemples : `invention_domains` / `domains`, `inventor_user_id` / `owner_id`, `public_summary` / `summary`, `full_description` / `description`, `publication_status` / `status`, `subscriptions` / `memberships`, `expressions_of_interest` / `interests`, `conversation_members` / `conversation_participants` et `verification_requests` / `verifications`.

## 4. Plan de migration sans destruction

1. Maintenir le schéma D1 existant sans suppression, renommage ou réinitialisation.
2. Convertir le modèle Drizzle vers SQLite/D1 et documenter les correspondances champ par champ.
3. Ajouter seulement les structures manquantes dans des migrations SQL versionnées et revues.
4. Préparer une sauvegarde avant la première écriture de schéma.
5. Tester les migrations sur une copie ou une base de test dédiée avant staging.
6. Vérifier contraintes, index, clés étrangères, rôles, visibilité privée et transactions/idempotence.
7. N'effectuer le déploiement qu'après compilation Worker réussie et tests des parcours critiques.

Aucun changement D1 n'a été appliqué pendant cette reprise.

## 5. R2 et confidentialité

- `PUBLIC_MEDIA` : images publiques uniquement.
- `PRIVATE_DOCUMENTS` : documents techniques, propriété intellectuelle, pièces de vérification et pièces jointes.
- Les clés d'objets privés ne doivent pas être exposées dans les réponses publiques.
- Toute lecture privée doit vérifier côté serveur l'identité, le rôle, la propriété ou le droit d'accès avant de streamer l'objet.
- Aucun bucket privé ne doit être rendu public.

## 6. Paiements et e-mails

Aucun prestataire de paiement n'est activé. Ne pas simuler de paiement ni activer un renouvellement automatique. Le choix du prestataire, les secrets, les webhooks signés et les tests réels seront traités séparément après validation. L'envoi d'e-mails n'est pas activé dans cette reprise.

## Read-only catalogue API

A standalone Cloudflare Worker module now exists at `worker/index.js`. It targets the already-created `inventafrik-staging` D1 schema without migrations or writes. Routes and constraints are documented in `worker/README.md`. Unit tests: `npm run test:worker` (Node built-in test runner; no third-party dependency required).

This Worker is a first backend milestone, not a full application deployment. Authentication, private object delivery, uploads, payments, admin operations, and the Next.js frontend are not implemented in this Worker yet.
