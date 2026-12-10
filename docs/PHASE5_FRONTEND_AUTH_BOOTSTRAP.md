# Phase 5 — Authentification D1, frontend et bootstrap administrateur

## Changements réalisés
- Les pages de connexion et d'inscription utilisent maintenant les routes Next.js de proxy vers le Worker D1.
- Le cookie `ia_session` est transmis au Worker côté serveur et le `Set-Cookie` du Worker est relayé au navigateur.
- La lecture de session des composants serveur et des gardes de pages consulte `/api/v1/auth/me` sur le Worker D1 ; les sessions PostgreSQL ne sont plus utilisées pour authentifier les pages.
- Les routes `/api/auth/login`, `/register`, `/logout`, `/me` et `/api/profile` sont raccordées aux endpoints D1.
- Le formulaire d'inscription impose un mot de passe de 12 caractères minimum.
- Ajout de `/api/v1/auth/bootstrap-admin`, protégé par `INVENTAFRIK_BOOTSTRAP_SECRET`, refusé si un rôle admin existe déjà, avec insertion conditionnelle atomique dans D1.

## Configuration de déploiement requise
- `INVENTAFRIK_API_URL=https://inventafrik-staging.cyberagonet.workers.dev` côté Next.js.
- Définir le secret Worker `INVENTAFRIK_BOOTSTRAP_SECRET` avec une valeur aléatoire d'au moins 32 caractères via Cloudflare Workers > inventafrik-staging > Settings > Variables and Secrets. Ne jamais le mettre dans Git ou dans une variable `NEXT_PUBLIC_*`.
- Déployer `worker/index.js` et `worker/auth.js` ensemble en conservant les bindings D1/R2, la date de compatibilité et l'observabilité existants.
- Après déploiement, appeler une seule fois `POST /api/v1/auth/bootstrap-admin` avec `Origin` égal à l'origine Worker, l'en-tête `X-InventAfrik-Bootstrap-Secret` et le JSON `{ "name": "...", "email": "...", "password": "..." }`.
- Utiliser une adresse et un mot de passe administrateur réels uniquement au moment de l'initialisation. Le secret de bootstrap doit ensuite être retiré des secrets Worker ou remplacé par une valeur inutilisable.

## Limites non encore levées
- Le Worker D1 doit encore être déployé et vérifié en ligne.
- Aucun compte administrateur n'a été créé.
- Les fonctions métier du dashboard (inventions, messages, propositions, administration, etc.) ne sont pas toutes migrées de PostgreSQL vers D1. Cette phase ne doit donc pas être interprétée comme une migration complète de l'application.
- Le formulaire profil historique possède des champs qui ne sont pas tous représentés dans le schéma D1 actuel ; les champs non pris en charge ne doivent pas être considérés comme persistés.
- Le build Next.js/typecheck n'a pas été exécuté faute de dépendances installées dans cet environnement.
