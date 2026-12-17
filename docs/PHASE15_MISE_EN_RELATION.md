# Phase 15 — Mise en relation (favoris, intérêts, messagerie, notifications)

## Périmètre livré (local, staging après go séparés : PR, migration, déploiement)

- **Favoris** : tout compte actif ajoute/retire une invention **publiée**,
  liste personnelle dans « Mon espace ». Privés : aucun compteur public,
  aucune liste publique.
- **Intérêts** : un compte actif **investisseur ou partenaire** (multi-rôle
  inclus) manifeste un intérêt pour une invention publiée, avec message
  d'introduction optionnel (1 000 caractères max). Un seul intérêt actif par
  couple utilisateur/invention (contrainte UNIQUE historique) ; après refus ou
  retrait, ré-exprimer rouvre la même ligne. Anti-spam : 8 demandes / 15 min.
  Pas d'intérêt sur sa propre invention ; un compte inventeur seul ou admin
  seul ne peut pas manifester d'intérêt.
- **Confidentialité avant acceptation** : l'inventeur voit le nom affiché, le
  rôle (investisseur/partenaire) et le pays de l'expéditeur. Jamais l'e-mail,
  le téléphone, la ville ni l'organisation. Symétrique côté expéditeur.
- **Messagerie** : la discussion n'existe qu'après **acceptation** par
  l'inventeur, entre les deux parties seulement. Messages texte (2 000
  caractères max, 60 / 15 min), historique, marquage lu à l'ouverture,
  compteur de non-lus. Chaque partie peut **bloquer** : plus aucun envoi,
  pour les deux (pas de déblocage dans cette tranche).
- **Admin** : aucun accès au contenu des messages par l'API (aucune route
  admin ne lit `messages`). Les transitions d'intérêt et les blocages sont
  audités dans `audit_logs` **sans contenu de message**.
- **Notifications in-app** : intérêt reçu / accepté / refusé, nouveau
  message ; liste + compteur non lu dans « Mon espace », tout marquer comme
  lu. **Aucun e-mail** : le canal e-mail n'est pas branché (étape séparée).

## Schéma : réutilisation + migration 0005 additive

Les tables historiques vérifiées sur la D1 staging sont réutilisées :
`favorites`, `expressions_of_interest` (statuts
submitted/viewed/accepted/declined/withdrawn), `conversations`,
`conversation_members` (last_read_at), `messages`.

`worker/0005_mise_en_relation.sql` ajoute uniquement, en
`CREATE ... IF NOT EXISTS` (idempotent, ré-exécutable) :

- `notifications` (type, acteur, invention, intérêt, conversation, lu) ;
- `conversation_links` (conversation ↔ intérêt accepté + invention, état de
  blocage). Une table de liaison plutôt que `ALTER TABLE ADD COLUMN`, car
  SQLite n'a pas d'`ADD COLUMN IF NOT EXISTS` : l'idempotence est préservée ;
- 3 index (notifications, intérêts par invention, favoris).

**Ordre de mise en service staging** : appliquer la migration 0005 sur la D1
staging **avant** de déployer le Worker (le nouveau code lit `notifications`
et `conversation_links`). Migration et déploiement = go séparés de
Bonaventure.

## API (toutes authentifiées, compte actif, écritures same-origin)

| Route | Rôle |
|---|---|
| `POST/DELETE /api/v1/my/favorites/:inventionId` | ajouter/retirer un favori |
| `GET /api/v1/my/favorites` | mes favoris (privé) |
| `GET /api/v1/my/connections/state/:inventionId` | état favori/intérêt pour le détail |
| `POST /api/v1/my/interests` | manifester un intérêt (investisseur/partenaire) |
| `GET /api/v1/my/interests` / `GET /api/v1/my/interests/received` | envoyés / reçus |
| `POST /api/v1/my/interests/:id/accept\|decline\|withdraw` | décision inventeur / retrait expéditeur |
| `GET /api/v1/my/conversations` | mes discussions + non-lus |
| `GET/POST /api/v1/my/conversations/:id/messages` | fil (marque lu) / envoyer |
| `POST /api/v1/my/conversations/:id/block` | bloquer |
| `GET /api/v1/my/notifications`, `POST /api/v1/my/notifications/read-all` | notifications |

Propriété stricte : l'intérêt ou la discussion d'autrui répond 404, y
compris pour un admin. Transitions conditionnelles en SQL (409 si le statut
a déjà changé), notification + audit dans le même batch.

## Interface

- Détail catalogue : bouton favori, formulaire d'intérêt (si rôle éligible),
  statut de la demande ; visiteur non connecté : invitation honnête à se
  connecter.
- « Mon espace » : notifications, demandes reçues (inventeur), demandes
  envoyées (investisseur/partenaire), discussions, favoris, profil.
  L'ancien message « mise en relation prochaine étape » est retiré.
- FR/EN, CSP à nonce inchangée, `textContent` uniquement, zéro `innerHTML`.

## Décisions et alternatives écartées

- **Réutiliser les tables historiques** plutôt que créer un modèle parallèle :
  elles correspondent au besoin (UNIQUE du couple, statuts, last_read_at).
- **Table de liaison** plutôt qu'ALTER : idempotence de la migration.
- **Pas de compteur public de favoris** : éviter la pression sociale et les
  fuites d'intérêt avant acceptation.
- **Pas de déblocage, pas de pièces jointes, pas de signalement** dans cette
  tranche : blocage définitif côté produit pour l'instant, à rouvrir si
  besoin avec une modération dédiée.
- **Admin sans lecture des messages** : la confiance prime ; un éventuel
  signalement avec métadonnées sera une tranche séparée.

## CI

Nouveau module Worker `worker/connections.js` : ajouter la ligne
`node --check worker/connections.js` dans `.github/workflows/ci.yml` via
l'interface web GitHub (l'intégration ne pousse pas les workflows).
Le script de déploiement staging envoie désormais 9 modules.
