# Phase 8 — Identité : approbation des comptes et administration

Décision de Bonaventure (2026-12-14) : **approbation manuelle obligatoire pour
tous les rôles** (inventeur, investisseur, partenaire) avant connexion au
lancement. L'inscription crée déjà les comptes en `pending` et la connexion
refuse déjà tout compte non `active` ; cette phase ajoute le processus
d'approbation qui manquait, dans le Worker (`worker/admin.js`, intégré par
`worker/index.js`), ainsi que le changement de mot de passe authentifié
(`worker/auth.js`).

## Règles appliquées

- Garde admin : session valide requise (401 sinon), rôle `admin` dans
  `user_roles` et compte `active` requis (403 sinon). Le modèle multi-rôle D1
  est respecté : un compte possédant le rôle admin parmi d'autres est admin.
- Transitions de statut, atomiques (mise à jour conditionnelle sur le statut
  courant, 409 si la transition est invalide ou si le statut a changé entre
  temps, 404 si l'utilisateur n'existe pas) :
  - `approve` : `pending` → `active`
  - `reject` : `pending` → `rejected`, sessions révoquées
  - `suspend` : `active` → `suspended`, sessions révoquées
  - `reactivate` : `suspended` → `active`
- Un admin ne peut ni se suspendre ni se refuser lui-même, et un compte
  possédant le rôle admin ne peut être ni suspendu ni refusé par cette API
  (protection contre le verrouillage hors de la plateforme).
- Toutes les actions d'écriture exigent une requête same-origin, comme les
  autres endpoints d'authentification.
- La liste des utilisateurs n'expose que des champs sûrs, jamais le hash du
  mot de passe ni aucun identifiant de session.

### Statut `rejected` et migration 0003

Les valeurs connues dans le code sont `pending`, `active`, `suspended`.
Aucune valeur de refus n'existait ; `rejected` est introduit, cohérent avec
les statuts d'invention, de vérification et de proposition du projet.

Vérification staging en lecture seule (2026-12-14) : la contrainte réelle est
`account_status TEXT NOT NULL DEFAULT 'pending' CHECK (account_status IN
('pending','active','suspended','closed'))` — `rejected` serait donc
**refusé par la base**. La migration
`worker/0003_account_status_rejected.sql` reconstruit la table `users` avec
le même schéma plus `'rejected'` (copie des données, suppression, renommage,
enregistrement dans `schema_migrations`). Elle doit être appliquée **avant**
le déploiement du Worker phase 8. Testée sur SQLite local avec données :
lignes préservées à l'identique, `rejected` refusé avant et accepté après,
valeur invalide toujours refusée, unicités et `display_name NOT NULL`
conservés, ré-exécution sans perte.

Limite D1 à connaître : D1 applique toujours les clés étrangères et
`PRAGMA defer_foreign_keys` ne supprime pas les actions `ON DELETE CASCADE`
déclenchées par `DROP TABLE users` (le `PRAGMA foreign_keys=OFF` du fichier
rend la migration correcte sur SQLite local mais doit être considéré comme
ignoré par D1). La migration est donc sûre telle quelle sur le staging
actuel, vérifié vide (0 utilisateur, 0 session), à condition de l'appliquer
avant tout bootstrap/inscription. Avec des données, il faut d'abord exporter
une sauvegarde, lister les FK entrantes et leurs actions, compter les lignes
des tables enfants en CASCADE, et le cas échéant détacher/réattacher ces
enfants — procédure détaillée en tête du fichier de migration. Les index
nommés éventuels sur `users` sont également à relever avant application
(`SELECT sql FROM sqlite_master WHERE tbl_name='users'`) : seuls les
auto-index des contraintes UNIQUE sont recréés automatiquement.

### Journal d'audit

Colonnes vérifiées sur le staging (2026-12-14) :
`audit_logs(id, actor_user_id, action, resource_type, resource_id,
metadata_json, created_at)`. Chaque décision admin écrit une ligne dans le
**même `env.DB.batch()`** que la transition ou la révocation : journal et
décision réussissent ou échouent ensemble. Actions : `user.approve`,
`user.reject`, `user.suspend`, `user.reactivate`, `user.revoke_sessions` ;
`actor_user_id` = admin, `resource_type='user'`, `resource_id` = compte cible,
`metadata_json` = `{from, to}` pour les transitions et
`{status, sessionsRevoked}` pour la révocation. L'insertion de transition est
conditionnée au statut de départ : une transition refusée (409/404) ne laisse
aucune ligne de journal. La table `moderation_actions` n'est pas utilisée
pour l'identité.

## Endpoints

Base : `/api/v1`. Réponses JSON `{ data, meta? }` ou `{ error }`, comme le
reste du Worker.

| Méthode | Chemin | Accès | Description |
|---|---|---|---|
| GET | `/admin/users?status=pending&page=1&limit=25` | admin | Liste paginée (limit borné à 100). `status` ∈ `pending` (défaut), `active`, `suspended`, `rejected`, `all` ; autre valeur → 400. Champs : id, email, nom, statut, dates, pays, ville, organisation, rôles. |
| POST | `/admin/users/:id/approve` | admin | `pending` → `active`. |
| POST | `/admin/users/:id/reject` | admin | `pending` → `rejected`, sessions révoquées. |
| POST | `/admin/users/:id/suspend` | admin | `active` → `suspended`, sessions révoquées. |
| POST | `/admin/users/:id/reactivate` | admin | `suspended` → `active`. |
| POST | `/admin/users/:id/revoke-sessions` | admin | Supprime toutes les sessions de l'utilisateur, sans changer son statut. Réponse : nombre de sessions révoquées. |
| POST | `/auth/password` | connecté | Corps `{ currentPassword, newPassword }`. Vérifie le mot de passe actuel (PBKDF2), applique la même politique que l'inscription (12 caractères minimum, lettres et chiffres), refuse un nouveau mot de passe identique, révoque toutes les autres sessions et conserve la session courante. Limitation de débit par compte et IP. |

Erreurs : `401 unauthorized`, `403 admin_required` /
`cannot_act_on_own_account` / `admin_account_protected` /
`origin_not_allowed`, `404 user_not_found`,
`409 invalid_status_transition`, `400 invalid_status_filter` /
`invalid_password` / `password_unchanged`,
`401 current_password_invalid`, `429 too_many_attempts`.

## Procédure staging — ordre obligatoire

1. **Sauvegarde** : exporter la base D1 staging (`wrangler d1 export`) et
   vérifier les compteurs (utilisateurs, sessions, tables enfants en
   CASCADE) ainsi que la définition actuelle de `users` et ses index nommés
   dans `sqlite_master`. État vérifié le 2026-12-14 : base vide.
2. **Migration** : appliquer `worker/0003_account_status_rejected.sql`
   (une seule fois ; vérifier ensuite `schema_migrations` version `0003`,
   `PRAGMA foreign_key_check` sans résultat, compteurs inchangés).
3. **Déploiement du Worker** phase 8 sur `inventafrik-staging`, avec le feu
   vert explicite de Bonaventure. Ne pas déployer avant la migration :
   un refus `reject` échouerait sur la contrainte CHECK.
4. **Bootstrap admin** : s'assurer que le secret
   `INVENTAFRIK_BOOTSTRAP_SECRET` est présent sur le Worker (nom uniquement ;
   ne jamais faire transiter sa valeur par le chat ou le dépôt ; si sa valeur
   est inconnue, la régénérer dans le tableau de bord Cloudflare avant
   l'appel). Appeler `POST /api/v1/auth/bootstrap-admin` depuis la même
   origine, avec l'en-tête secret et `{ email, name, password }` de
   l'administrateur initial (mot de passe : 12 caractères minimum, lettres
   et chiffres, choisi et saisi par Bonaventure, jamais partagé en clair
   dans le chat). Vérifier la réponse `201 first_admin_created`, puis se
   connecter et vérifier `GET /api/v1/auth/me` (rôle `admin`).
5. **Retrait immédiat du secret** `INVENTAFRIK_BOOTSTRAP_SECRET` du Worker
   staging : l'endpoint devient alors indisponible (`404`), et un second
   bootstrap est de toute façon refusé (`409`) puisqu'un admin existe.
6. Approuver ensuite les comptes `pending` via les endpoints ci-dessus ;
   vérifier qu'une ligne `audit_logs` est écrite pour chaque décision.

Le Worker expose déjà `POST /api/v1/auth/bootstrap-admin`, protégé par le
secret (en-tête `x-inventafrik-bootstrap-secret`, comparaison en temps
constant, secret d'au moins 32 caractères exigé, refusé dès qu'un compte
admin existe, création atomique protégée contre les appels concurrents).
Vérifié en phase 8 : aucun défaut réel trouvé, code inchangé.

## Hypothèses de schéma — état après vérification staging

Vérifié en lecture seule sur le staging le 2026-12-14 : colonnes de `users`
(`id, email, email_normalized` UNIQUE, `phone_e164` UNIQUE, `password_hash,
display_name` NOT NULL, `account_status` avec la contrainte CHECK ci-dessus,
`email_verified_at, phone_verified_at, last_login_at, created_at,
updated_at`) et colonnes de `audit_logs` / `moderation_actions`. Restent à
confirmer au premier appel réel : `GROUP_CONCAT` sur `user_roles` dans la
liste admin (fonction SQLite standard, supportée par D1), les index nommés
éventuels sur `users` et les actions FK des tables historiques référençant
`users` (à relever avant la migration 0003, voir ci-dessus).

## Tests

`tests/worker/identity.test.mjs` : D1 factice en mémoire qui exécute
réellement les transitions et révocations. Couverture : refus anonyme et
non-admin, liste `pending` par défaut sans champs d'identification,
approbation puis connexion réussie, refus puis connexion refusée, suspension
avec révocation des sessions et réactivation, auto-suspension interdite,
protection des comptes admin, transitions invalides (409), utilisateur
inconnu (404), révocation de sessions, changement de mot de passe (succès,
mauvais mot de passe actuel, mot de passe faible, révocation des autres
sessions uniquement, session requise), journal d'audit (une ligne par
décision avec acteur/action/ancien et nouveau statut, aucune ligne pour une
décision refusée, échec d'audit simulé = décision annulée). La migration
0003 a été testée séparément sur SQLite local avec données (voir ci-dessus).
