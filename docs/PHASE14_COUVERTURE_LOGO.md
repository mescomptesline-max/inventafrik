# Phase 14 — Photo de couverture + vrai logo

Suite du parcours complet validé le 2026-12-17 (inscription → approbation →
création → soumission → modération → catalogue). Deux limites constatées en
direct sont corrigées, plus le vrai logo dans l'en-tête.

## Photo de couverture du catalogue

- `GET /api/v1/inventions` expose `coverMediaId` et `coverUrl`
  (`/api/v1/media/<id>/content`, route de lecture existante) : première photo
  publique de l'invention (`access_level='public'`, bucket public, image,
  tri `created_at, id`), ou `null` sans photo.
- Aucune fuite : le catalogue ne liste que les inventions `published`, et la
  route média re-vérifie la publication avant de servir une photo publique
  (règle phase 10 inchangée). Aucune URL de bucket.
- Carte catalogue : couverture `object-fit:cover` (180 px) si photo, sinon
  repli sur le bandeau domaine existant ; en cas d'erreur de chargement de
  l'image, elle se retire et le bandeau reste.

## Cadrage de l'image du détail

`img.photo` : `height:auto; max-height:520px; object-fit:contain` sur fond
blanc — portrait, paysage et logo s'affichent en entier, sans fragment coupé.
Même correction sur l'écran admin.

## Vrai logo

- Routes `GET|HEAD /brand/logo-fr.webp` et `/brand/logo-en.webp`, servies par
  le Worker (`worker/brand.js`, nouveau module), `image/webp`, cache
  `public, max-age=604800, immutable`. POST refusé (405), autre langue 404.
- Fichiers source inchangés : `public/brand/logo-fr.webp` (1774×887) et
  `logo-en.webp` (1536×1024), embarqués en base64 dans le module généré.
  Régénération après remplacement d'un logo :
  `node scripts/generate-brand-module.mjs` (ne pas éditer `brand.js` à la main).
- En-têtes public et admin : logo selon la langue, fond blanc arrondi (les
  logos sont sur fond blanc, l'en-tête est bleu nuit), repli texte
  « InventAfrik » affiché tant que l'image n'est pas chargée et en cas d'échec.
- **Note honnête** : le logo FR est la version brillante/3D, le EN la version
  plate. Harmonisation (plate des deux côtés recommandée) en attente de la
  décision et du fichier de Bonaventure ; aucun logo retouché ici.
- CSP inchangée (`img-src 'self'` couvre `/brand/...`), zéro `innerHTML`.

## Déploiement (à venir, go séparé)

- Nouveau module `worker/brand.js` (~233 Ko base64) : ajouté à
  `scripts/deploy-worker-staging.mjs` (8 modules) et à inclure dans le payload
  de déploiement compressé habituel.
- **CI** : ajouter la ligne `node --check worker/brand.js` dans
  `.github/workflows/ci.yml` via l'interface web GitHub (l'intégration ne peut
  pas pousser les workflows).
- La PR inclura aussi `worker/0004_seed_invention_domains.sql`, déjà appliqué
  sur staging le 2026-12-17, pour aligner le dépôt avec la base.

## Tests

`tests/worker/phase14-cover-logo.test.mjs` : couverture présente/absente,
restrictions SQL (publiée + public uniquement), routes logo 200/type/cache/
HEAD/405/404, en-têtes logo + repli texte, CSP, cadrage CSS.
