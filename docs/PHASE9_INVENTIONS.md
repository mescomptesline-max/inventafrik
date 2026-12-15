# Phase 9 — Inventions en écriture (Worker D1)

Tranche API uniquement (pas de front), construite sur le schéma D1 réel
vérifié le 2026-12-14 : `inventions.publication_status` accepte déjà
`draft | pending_review | published | rejected | archived`,
`moderation_note` et `published_at` existent, `slug` est `UNIQUE NOT NULL`.
**Aucune migration** n'est requise pour cette tranche. `archived` reste
réservé à une action ultérieure (propriétaire/admin) et n'est pas
atteignable ici.

## Règles

- Écriture réservée aux comptes **actifs** portant le rôle `inventor`
  (ou `admin`, pour permettre au propriétaire de la plateforme de tester).
  Sans session : `401`. Session d'un compte `pending`/`suspended`/
  `rejected` : `403 account_not_active`. Rôle insuffisant :
  `403 inventor_required` / `403 admin_required`.
- Propriété stricte : l'invention d'autrui est indiscernable d'une
  invention inexistante (`404`), y compris publiée, sur les endpoints
  `/my`.
- Cycle : `draft` → (submit) → `pending_review` → (approve) →
  `published` ; `pending_review` → (reject + motif) → `rejected` ;
  éditer une invention `rejected` la ramène en `draft` (le motif reste
  visible jusqu'à la resoumission, qui l'efface). Édition/suppression
  uniquement en `draft`/`rejected` ; `pending_review` et `published`
  sont verrouillés pour le propriétaire (`409 invention_locked`).
- Transitions atomiques : `UPDATE` conditionnel sur le statut courant,
  `409 invalid_status_transition` si le statut a changé entre-temps.
- Décisions admin : `audit_logs` **et** `moderation_actions` écrits dans
  le même `batch()` que la transition, gardés par la condition
  `pending_review` (pas de journal mensonger en cas de course). La
  soumission du propriétaire écrit aussi une ligne `audit_logs`.
- Écritures same-origin (`403 origin_not_allowed`), comme l'auth.

## Endpoints propriétaire

| Méthode | Chemin | Effet |
|---|---|---|
| POST | `/api/v1/my/inventions` | Crée un brouillon (201) |
| GET | `/api/v1/my/inventions?status=all\|draft\|…&page&limit` | Liste ses inventions |
| GET | `/api/v1/my/inventions/:id` | Lit son invention (404 si autrui) |
| PATCH | `/api/v1/my/inventions/:id` | Édite (draft/rejected uniquement) |
| DELETE | `/api/v1/my/inventions/:id` | Supprime (draft/rejected uniquement) |
| POST | `/api/v1/my/inventions/:id/submit` | Soumet à modération |

## Endpoints admin

| Méthode | Chemin | Effet |
|---|---|---|
| GET | `/api/v1/admin/inventions?status=pending_review` | File de modération (défaut) |
| GET | `/api/v1/admin/inventions/:id` | Détail + inventeur |
| POST | `/api/v1/admin/inventions/:id/approve` | Publie (`published_at` posé) |
| POST | `/api/v1/admin/inventions/:id/reject` | Refuse, corps `{ "reason": "…" }` obligatoire |

Après approbation, l'invention apparaît dans le catalogue public existant
(`GET /api/v1/inventions` et `/api/v1/inventions/:slug`), inchangé.

## Validation serveur

- `title` 3–160, `summary` 20–600, `description` 50–10 000 caractères
  (obligatoires dès le brouillon, colonnes `NOT NULL`).
- `problem`, `solution` optionnels, ≤ 5 000.
- `domainId` optionnel au brouillon, doit exister et être actif ;
  `countryCode` ISO 2 lettres ; `stage` parmi
  `concept|prototype|tested|market_ready|commercialized`.
- Soumission exige domaine actif, pays et stade
  (`400 invention_incomplete` avec le détail par champ).
- Slug généré à la création depuis le titre (accents retirés) + suffixe
  aléatoire de 6 hexadécimaux, unicité vérifiée ; stable ensuite.
- Erreurs de champ : `400 invalid_invention_data` + objet `fields`.

## Hors périmètre / limites connues

- **Médias (R2 public/privé)** : tranche suivante. `invention_media`
  existe, mais l'upload, les types/tailles, l'autorisation serveur sur
  les documents privés et le nettoyage à la suppression méritent leur
  propre tranche ; rien n'est simulé ici.
- Pas d'archivage/dépublication, pas d'édition d'invention publiée
  (toute modification post-publication repassera par la modération,
  à concevoir), pas de notification à l'inventeur (e-mail non branché),
  pas de rate-limit spécifique écriture, pas de front.
- Le catalogue public expose `full_description` dès la publication
  (comportement existant) : les inventeurs doivent le savoir avant de
  soumettre — à signaler dans l'interface de soumission.

## Tests

`tests/worker/inventions.test.mjs` (7 tests) exécute le vrai SQL du
Worker sur SQLite réel (`node:sqlite`) avec le schéma staging, catalogue
public inclus : création/validation, refus non-actif/non-inventeur,
propriété 404, édition/suppression, soumission incomplète, verrous 409,
file admin, publication visible au catalogue, refus motivé et
resoumission, audit + `moderation_actions`.
