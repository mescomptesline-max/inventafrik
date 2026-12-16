# Phase 10 — Médias d'invention sur R2 (Worker D1)

Tranche API uniquement (pas de front), sur le schéma D1 réel vérifié le
2026-12-14 : `invention_media` impose `media_kind`
(`image|video|document|other`), `access_level`
(`public|authenticated|restricted`), `bucket_name`
(`inventafrik-staging-public|inventafrik-staging-private`),
`object_key`, `uploaded_by`. **Aucune migration** requise.
⚠️ Les noms de bucket sont figés dans le `CHECK` : renommer les buckets
en production exigera une migration de schéma à ce moment-là.

Bindings utilisés : `PUBLIC_MEDIA` (bucket public) et
`PRIVATE_DOCUMENTS` (bucket privé), déjà présents sur le Worker staging.
Aucune URL publique de bucket n'est exposée : **toute lecture passe par
le Worker**, qui applique l'autorisation serveur à chaque requête.

## Deux catégories

| | Média public | Document privé |
|---|---|---|
| Champ `access` | `public` | `private` |
| Types acceptés | JPEG, PNG, WebP | PDF, JPEG, PNG, WebP |
| Taille max | 5 Mio | 10 Mio |
| Bucket / `access_level` | `PUBLIC_MEDIA` / `public` | `PRIVATE_DOCUMENTS` / `restricted` |
| Lecture | Tous, **uniquement si l'invention est publiée** | Propriétaire actif et admin uniquement |

- **SVG refusé** dans les deux catégories : un SVG peut contenir du
  script et serait dangereux servi en ligne. Vidéo hors périmètre v1.
- Validation stricte : le type MIME déclaré doit correspondre à la
  **signature binaire** (magic bytes JPEG/PNG/WebP/PDF), sinon
  `415 file_signature_mismatch` ; type non autorisé pour la catégorie :
  `415 unsupported_media_type` ; fichier vide : `400` ; trop gros :
  `413 file_too_large` (avec `maxBytes`).
- Clé d'objet générée serveur : `inventions/{inventionId}/{mediaId}.{ext}`
  (jamais le nom client). Nom de fichier nettoyé (chemin retiré,
  caractères de contrôle retirés, 120 caractères max) et conservé comme
  métadonnée d'affichage.
- Ordre d'écriture sûr : objet R2 d'abord, ligne D1 ensuite ; si
  l'insertion échoue, l'objet est supprimé (pas d'orphelin inaccessible
  laissé derrière). Suppression : ligne d'abord, objet ensuite (un objet
  orphelin éventuel est injoignable, aucune ligne ne le référence) ;
  la suppression R2 est idempotente, un second `DELETE` répond `404`.
  Supprimer une invention (draft/rejected) supprime aussi ses objets R2.

## Règles d'accès

- Upload/liste/suppression : propriétaire **actif** (rôle `inventor` ou
  `admin`), invention en `draft`/`rejected` uniquement ;
  `pending_review`/`published` verrouillés (`409 invention_locked`),
  comme l'édition de texte. Écritures same-origin.
- Propriété stricte : l'invention ou le média d'autrui est
  indiscernable d'un inexistant (`404`). Sans session : `401` en
  écriture ; compte non actif : `403 account_not_active`.
- Lecture `GET /api/v1/media/:mediaId/content` :
  - média public + invention **publiée** : tout le monde, `inline`,
    `cache-control: public, max-age=300` ;
  - média public + invention non publiée : aperçu propriétaire/admin
    uniquement, `private, no-store` ; les autres reçoivent `404` —
    aucune URL devinable ne donne accès à un brouillon ;
  - document privé : propriétaire actif ou admin avec session,
    `attachment`, `private, no-store` ; anonyme et autres utilisateurs
    reçoivent le même `404` qu'un média inexistant, **y compris après
    publication** de l'invention.
  - Toujours : `content-type` validé à l'upload,
    `x-content-type-options: nosniff`, nom de fichier assaini en ASCII
    dans `content-disposition`.
- Le détail public du catalogue (`GET /api/v1/inventions/:slug`)
  exposait déjà l'`id` des médias publics : le front construira l'URL
  `/api/v1/media/{id}/content` à partir de cet id.

## Limites anti-abus

- **12 médias maximum par invention** (`409 media_limit_reached`).
- Uploads rate-limités par utilisateur via le garde existant
  `auth_rate_limits` : **8 uploads / 15 minutes**, ensuite `429`.
- `Content-Length` déclaré > 11 Mio refusé avant lecture du corps.

## Endpoints

| Méthode | Chemin | Effet |
|---|---|---|
| POST | `/api/v1/my/inventions/:id/media` | Upload multipart (`file`, `access=public\|private`) → 201 |
| GET | `/api/v1/my/inventions/:id/media` | Liste ses médias (métadonnées + `url`) |
| DELETE | `/api/v1/my/inventions/:id/media/:mediaId` | Supprime ligne + objet |
| GET | `/api/v1/admin/inventions/:id/media` | Liste pour modération (admin) |
| GET | `/api/v1/media/:mediaId/content` | Lecture autorisée serveur (voir règles) |

## Hors périmètre / limites connues

- Pas d'antivirus ni d'analyse de contenu des PDF, pas de
  redimensionnement/miniatures, pas d'URLs signées (lecture Worker
  uniquement, plus sûre à ce stade), pas de requêtes `Range`/streaming
  vidéo, pas de front.
- Pas d'édition des médias d'une invention publiée (cohérent avec le
  verrouillage du texte ; toute modification repassera par modération).
- L'admin peut lire les documents privés pour modérer : à annoncer aux
  inventeurs dans l'interface de soumission, comme l'exposition de la
  description complète dès publication.

## Tests

`tests/worker/media.test.mjs` (8 tests) : vrai SQL sur SQLite réel +
faux R2 en mémoire — upload public/privé cohérent (ligne, bucket, clé),
validation type/signature/taille/SVG, propriété 404, non-actif refusé,
verrou 409 après soumission, média public invisible avant publication
et servi après (en-têtes vérifiés), document privé
propriétaire/admin uniquement même après publication, suppression
ligne + objet et nettoyage à la suppression d'invention, plafond de
12 et rate-limit.
