# Phase 11 — Écran d'approbation admin

## Principe
Page servie par le Worker lui-même à `GET /admin` (`worker/admin-page.js`),
même origine que l'API : aucun projet Pages, aucune migration, aucun nouvel
endpoint. La page ne contient aucun secret ; elle utilise la vraie connexion
(`POST /api/v1/auth/login`, cookie de session HttpOnly) et vérifie le rôle
via `GET /api/v1/auth/me`. Un compte non admin est refusé clairement (et
déconnecté). Le mot de passe est envoyé une fois à l'API, jamais stocké.

## Parcours (téléphone d'abord, FR par défaut, bascule EN)
1. Connexion e-mail + mot de passe.
2. **Onglet Comptes** : file `pending` par défaut (tous rôles), boutons
   Approuver / Rejeter avec confirmation en deux touches. Onglets Actifs
   (Suspendre, Révoquer les sessions), Suspendus (Réactiver), Rejetés
   (lecture seule : l'API ne prévoit pas de réactivation depuis `rejected`).
   Aucune action proposée sur son propre compte ; les comptes admin restent
   protégés côté serveur.
3. **Onglet Inventions** : file `pending_review`, détail complet (résumé,
   description, problème, solution, inventeur), médias listés — aperçu des
   photos publiques, lien vers les documents privés lus via
   `GET /api/v1/media/:id/content` (session admin exigée par l'API).
   Publier, ou Rejeter avec motif obligatoire (3–1000 caractères, visible
   par l'inventeur).
4. Listes paginées (25 par page, bouton « Charger plus »), états
   chargement / vide / erreur propres, erreurs API traduites en français
   (et en anglais), liste actualisée après chaque décision et en cas de
   conflit de statut (409).

## Sécurité de la page
- CSP stricte à nonce par réponse (`default-src 'none'`, aucun
  `unsafe-inline`, `frame-ancestors 'none'`), `no-store`, `noindex`,
  `nosniff`, `referrer-policy: no-referrer`.
- Données API affichées uniquement via `textContent`/`createElement` —
  jamais `innerHTML` — car noms, titres et descriptions viennent des
  utilisateurs (anti-XSS). Testé.
- Toutes les décisions passent par les endpoints admin existants, qui
  revérifient session, rôle, same-origin et transitions ; la page n'ajoute
  aucune surface d'écriture.

## Limites assumées
- Pas d'inscription, pas de réinitialisation de mot de passe, pas de
  gestion des rôles dans cet écran : uniquement l'approbation des comptes
  et la modération des inventions.
- Pas de motif de rejet pour les comptes (l'API identité n'en accepte pas ;
  le motif obligatoire concerne les inventions). À ajouter côté API si
  Bonaventure le souhaite.
- Logo en texte (« InventAfrik ») : les logos du repo sont des binaires
  Next.js non servis par le Worker ; aucun binaire nouveau ajouté.
- L'admin peut lire les documents privés pour modérer : à annoncer aux
  inventeurs dans la future interface de soumission, de même que la
  description complète devient publique à la publication.

## Fichiers
- Créés : `worker/admin-page.js`, `tests/worker/admin-page.test.mjs`,
  `docs/PHASE11_ECRAN_ADMIN.md`
- Modifiés : `worker/index.js` (branchement `routeAdminPage`),
  `.github/workflows/ci.yml` (ligne `node --check worker/admin-page.js`,
  à ajouter via l'interface web GitHub)
