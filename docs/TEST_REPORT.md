# Rapport de tests — exécutés réellement

Environnement : sandbox Linux, Node 22, PostgreSQL 16 local, build de production Next.js 16 (`next build` puis `next start -p 3100`), variables de test `PAYMENT_WEBHOOK_SECRET` et `CRON_SECRET` définies, cookies `Secure` actifs.

| Étape | Commande | Résultat |
|---|---|---|
| Génération des types | `npx next typegen` | ✅ réussi |
| TypeScript | `tsc --noEmit` | ✅ 0 erreur |
| Build de production | `npm run build` | ✅ réussi (toutes les routes compilées) |
| Tests unitaires | `npx vitest run tests/unit` | ✅ **19 / 19** |
| Tests d'intégration (serveur + base réels) | `npx vitest run tests/integration` | ✅ **62 / 62** (≈ 4,5 s) |

Il y a eu 3 échecs lors des premières exécutions, tous corrigés puis rejoués : (1) attente de test erronée sur le compteur « non lu » après réponse, (2) cache de surcharges de traduction par processus (remplacé par un chargement par requête), (3) comptage d'occurrences faussé par la charge RSC dans le HTML.

## Couverture (intégration)

* **Authentification & sessions** : inscription, connexion, cookie HttpOnly/Secure/SameSite, déconnexion + rejeu de cookie volé, identifiants invalides, **blocage brute-force (429)**, doublon d'e-mail, mot de passe faible, **rôle admin refusé**, mass-assignment ignoré, partenaire en attente, **CSRF**.
* **Permissions par rôle** : visiteurs → API privées (401) et pages (redirection), utilisateurs ordinaires → API/pages admin (403/redirection), investisseur ne peut pas créer d'invention, pas d'auto-élévation de rôle.
* **Inventions** : brouillon, validation, soumission, invisibilité avant modération, modération (rôle, motif obligatoire), exposition **des seuls champs publics**, filtres/tri, masquage des sections confidentielles aux visiteurs (HTML), injection SQL, 404.
* **IDOR** : lecture/modif/suppression/statut/média d'autrui → 404 ; investisseur ne modifie pas le profil d'un autre ; identifiants mal formés → 404.
* **Médias & fichiers privés** : upload d'image réelle, rejet d'exécutable déguisé, vidéos en liste blanche, route publique inoffensive (traversée), document privé (visiteur 401, autres 404, propriétaire 200, admin 200 **journalisé**, auteur d'une proposition acceptée 200).
* **Favoris, intérêts, propositions** : bascule favori, intérêt unique + notification, validation, parties uniquement, acceptation/examen/retrait, accès aux documents après acceptation.
* **Messagerie** : création, notifications, non-lus, participants seulement (admin exclu), pièces jointes privées, accusés de lecture, recherche limitée à l'utilisateur, règles de premier contact.
* **Notifications** : liste, lu/non lu, isolement entre utilisateurs.
* **Vérifications** : dépôt de justificatifs privés, accès limité, workflow admin complet (info demandée → réponse → validée), **badge uniquement après validation**.
* **Administration** : 17 pages rendues, propositions sans contenu confidentiel, refus motivé, remodération après modification, suspension (sessions tuées, connexion bloquée, réactivation), pas d'auto-suspension, changement de rôle audité, paramètres/domaines/contenus/traductions, signalements & contacts.
* **Adhésions/paiements** : checkout → **501**, auto-renouvellement → 501, octroi/révocation manuelle sans paiement fictif, **webhook** (signature invalide 401, traitement unique, doublon neutralisé, montant insuffisant, échec + notification), cron protégé.
* **i18n / en-têtes / erreurs** : FR et EN sans mélange, préférence mémorisée (cookie + compte), statistiques réelles, en-têtes de sécurité, aucun CORS, 404 de marque, contrat d'erreur JSON, pages publiques.

## Non testé / non réalisé (à ne pas considérer comme validé)

* Rendu **responsive** sur appareils réels (Android/iPhone/tablettes) et test visuel navigateur : non exécutés (aucun navigateur dans le sandbox) ; la mise en page est construite mobile-first (menu mobile, tableaux empilés, grilles adaptatives) mais n'a pas été vérifiée visuellement.
* Tests end-to-end navigateur (Playwright), accessibilité automatisée, performance (Lighthouse), charge.
* Cloudflare Workers / D1 / R2 : aucun accès, aucun test.
* Paiements réels, e-mails, renouvellement automatique : non branchés, donc non testés.
