# Phase 4 — Authentification et profils D1

## Objectif
Porter l'identité de l'application Arena vers le schéma D1 déjà existant, sans écraser le modèle ni supprimer les données.

## Modèle conservé
- `users`: email, email_normalized, password_hash, display_name, account_status.
- `user_roles`: rôles séparés (inventor, investor, partner, admin).
- `profiles`: pays, ville, organisation, biographie, site web, avatar et langue.
- `inventor_profiles`, `investor_profiles`, `partner_profiles`: attributs spécifiques aux rôles.

## Ajout de schéma (migration 0002)
- `auth_sessions`: hash SHA-256 du jeton de session, expiration et métadonnées limitées.
- `auth_rate_limits`: limitation des essais de connexion.

Migration appliquée au D1 `inventafrik-staging` le 8 décembre 2026. Les tables historiques ne sont ni supprimées ni réinitialisées. Le journal contient `0001` et `0002`. Les tables métier utilisateurs et profils restent vides après migration.

## Sécurité implémentée dans le Worker
- PBKDF2-HMAC-SHA-256, 310 000 itérations, sel aléatoire propre à chaque mot de passe.
- Comparaison en temps constant du condensat.
- Dérivation factice en cas de compte inconnu pour réduire les différences temporelles.
- Jeton de session aléatoire 256 bits; seul son SHA-256 est stocké.
- Cookie HttpOnly, Secure, SameSite=Lax, durée 14 jours.
- Révocation serveur à la déconnexion.
- Limite de 8 essais sur 15 minutes puis blocage de 15 minutes.
- Vérification Origin pour les opérations mutantes.
- Rôle admin interdit à l'inscription publique.
- Profil consulté/modifié uniquement par l'utilisateur authentifié.

## API
- POST `/api/v1/auth/register`
- POST `/api/v1/auth/login`
- POST `/api/v1/auth/logout`
- GET `/api/v1/auth/me`
- GET/PATCH `/api/v1/profile`

Les comptes créés commencent avec `account_status='pending'`; ils ne peuvent pas ouvrir de session tant qu'ils ne sont pas activés par un processus d'approbation administrateur.

## Vérifications effectuées
- `node --check` sur les deux modules Worker.
- 8 tests Node intégrés passés (catalogue, health, méthodes, Origin, rôle public, validation mot de passe, insertions dans les tables D1 attendues).
- Contrôle D1 après migration: tables `auth_sessions` et `auth_rate_limits` présentes; journal `0001`, `0002`; `users=0`, `profiles=0`.

## Non terminé / conditions avant lancement
- Le Worker distant n'a pas encore été mis à jour avec ce code dans cette phase.
- Pas encore de test de bout en bout contre un navigateur réel.
- Pas de bootstrap administrateur ni interface d'approbation des comptes.
- Pas de vérification email, récupération de compte, réinitialisation de mot de passe ou MFA.
- Les hash Argon2 du modèle PostgreSQL Arena ne sont pas importés. Les utilisateurs D1 étaient vides; un import futur nécessitera un parcours de réinitialisation dédié.
- Le frontend Next.js doit être adapté pour consommer les routes same-origin et le cookie de session.
