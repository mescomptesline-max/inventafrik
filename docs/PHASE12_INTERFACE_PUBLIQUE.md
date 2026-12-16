# Phase 12 — Interface publique et inventeur

## Principe
Application monopage servie par le Worker lui-même (`worker/public-page.js`)
à `GET /`, `/inscription`, `/connexion`, `/mon-espace`, même origine que
l'API : aucun projet Pages, aucune migration, **aucun nouvel endpoint**.
Elle utilise l'API existante : catalogue public et domaines, inscription,
connexion/déconnexion, `/me`, profil, inventions du propriétaire, médias.
Téléphone d'abord, peu de texte, FR par défaut, bascule EN sans résidu.

## Parcours
1. **Visiteur** : accueil (présentation inventeurs/investisseurs/partenaires),
   catalogue des inventions publiées avec recherche et filtre par domaine,
   détail d'une invention publiée avec ses photos publiques, description,
   problème et solution. États chargement/vide/erreur propres.
2. **Inscription** : rôle (inventeur/investisseur/partenaire), nom, e-mail,
   pays africain, ville/organisation optionnelles, champ spécifique au rôle,
   mot de passe (12 caractères minimum, lettres et chiffres, confirmation).
   Message honnête avant et après envoi : le compte est en attente
   d'**approbation manuelle** avant la première connexion (règle phase 8).
3. **Connexion** : compte `pending`/`suspended`/`rejected`/`closed` refusé
   avec un message clair par statut, sans accès à l'espace. Erreurs traduites
   FR/EN.
4. **Espace inventeur** (compte actif `inventor` ou `admin`) : mes inventions
   filtrées par statut (brouillons, en modération, publiées, refusées),
   création/édition de brouillon (titre, résumé, description, problème,
   solution, domaine, pays, stade), suppression, motif de refus visible,
   édition d'un refusé qui repart en brouillon, resoumission.
   Photos publiques et documents privés : ajout/suppression dans les limites
   annoncées (JPEG/PNG/WebP 5 Mo, PDF/image 10 Mo, 12 fichiers max),
   verrouillés dès la soumission comme côté API.
5. **Avertissements obligatoires avant soumission**, avec case à cocher :
   après publication, la description complète et les photos publiques sont
   visibles de tous sans connexion ; les documents privés restent invisibles
   du public mais l'administration peut les lire pour la modération.
6. **Investisseur/partenaire actif** : espace minimal honnête (accueil,
   profil éditable, accès catalogue). La mise en relation est la tranche
   suivante ; rien n'est simulé.
7. **Profil** : nom, pays, ville, organisation, présentation, via l'API
   profil existante (les champs non affichés sont préservés).

## Sécurité de la page
- CSP stricte à nonce par réponse (`default-src 'none'`, aucun
  `unsafe-inline`, `frame-ancestors 'none'`), `no-store`, `noindex`
  (staging), `nosniff`, `referrer-policy: no-referrer`.
- Données API/utilisateurs affichées uniquement via
  `textContent`/`createElement` — jamais `innerHTML`. Testé.
- Mot de passe envoyé une fois à l'API, jamais stocké ; aucune donnée
  sensible dans la page. Toutes les écritures passent par les endpoints
  existants qui revérifient session, rôle, statut, propriété et same-origin.

## Limites assumées
- Pas de réinitialisation de mot de passe (canal e-mail non branché), pas de
  vérification d'e-mail, pas de notifications.
- Pays limité à la liste africaine dans les sélecteurs (plateforme
  panafricaine) ; l'API accepte tout code ISO-2.
- Mise en relation, favoris, propositions, messagerie : tranche suivante.
- Logo en texte, comme l'écran admin ; aucun binaire nouveau.
- La bascule de langue recharge la vue courante (un formulaire en cours de
  saisie repart à zéro) — à améliorer si gênant à l'usage.

## Fichiers
- Créés : `worker/public-page.js`, `tests/worker/public-page.test.mjs`,
  `docs/PHASE12_INTERFACE_PUBLIQUE.md`
- Modifiés : `worker/index.js` (branchement `routePublicPage`),
  `.github/workflows/ci.yml` (ligne `node --check worker/public-page.js`,
  à ajouter via l'interface web GitHub)
