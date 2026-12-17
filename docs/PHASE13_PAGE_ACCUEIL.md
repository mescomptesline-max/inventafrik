# Phase 13 — Page d'accueil publique enrichie

## Principe
La page d'accueil réelle du staging est servie par le Worker
(`worker/public-page.js`). Cette phase l'enrichit sans nouvel endpoint,
sans migration D1 et sans toucher aux données existantes.

## Ajouts
- Hero aux couleurs du logo (bleu nuit et vert), slogan FR/EN dans l'en-tête,
  appels à l'action inventeur et investisseur, accès catalogue.
- Points de confiance honnêtes : comptes approuvés manuellement, documents
  privés protégés, inventions modérées avant publication.
- Chiffres réels uniquement, lus depuis l'API existante : total des
  inventions publiées (`meta.total` du catalogue non filtré) et nombre de
  domaines actifs. Aucun chiffre inventé, aucun témoignage d'exemple.
- Grille des domaines depuis `GET /api/v1/domains` ; un clic filtre le
  catalogue et y fait défiler la page.
- Cartes inventeur, investisseur et partenaire, fonctionnement en
  3 étapes, catalogue en grille, appel final et pied de page.
- Mise en page large sur ordinateur, les formulaires et espaces restent
  en colonne étroite. Téléphone d'abord, FR par défaut, bascule EN.

## Limites assumées
- Pas de photo de couverture dans les cartes du catalogue : l'API liste
  ne renvoie pas les médias. Ajouter un champ couverture côté API sera
  une tranche séparée, en lecture seule.
- Pas de prix d'adhésion affiché : le paiement n'est pas branché et la
  société porteuse n'est pas encore créée.
- Logo toujours en texte dans le Worker : servir les fichiers
  `public/brand/logo-fr.webp` et `logo-en.webp` demandera une route
  d'assets statiques ou un objet R2 public avec cache, à décider avant
  le domaine définitif. Le logo FR du dépôt est en version brillante,
  le logo EN en version plate : harmoniser les deux fichiers.
- Le script `scripts/deploy-worker-staging.mjs` envoie désormais tous
  les modules importés par `worker/index.js` ; il n'envoyait que
  `index.js` et `auth.js`.

## Fichiers
- Modifiés : `worker/public-page.js`,
  `tests/worker/public-page.test.mjs`,
  `scripts/deploy-worker-staging.mjs`
- Créé : `docs/PHASE13_PAGE_ACCUEIL.md`
