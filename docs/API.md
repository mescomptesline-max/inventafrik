# API InventAfrik (JSON, même origine)

Contrat commun
* Succès : `2xx` + JSON. Erreur : `{ "error": { "code", "message" (traduit FR/EN selon cookie `ia_locale`), "fields"? } }`.
* Codes : `400 validation|bad_request|file_*` · `401 unauthorized` · `403 forbidden|csrf|account_*|membership_required` · `404 not_found` (aussi pour les ressources d'autrui) · `409 conflict|invalid_state|email_taken` · `413` · `429 rate_limited` (+`Retry-After`) · `501/503 not_configured`.
* Méthodes non sûres : en-tête `Origin` identique à l'hôte requis (sinon `403 csrf`). Aucun en-tête CORS n'est émis.
* Session : cookie `ia_session` (HttpOnly, Secure en production, SameSite=Lax), vérifié en base à chaque requête.
* Rôles : V = visiteur, A = tout utilisateur connecté, I = inventeur, F = investisseur, P = partenaire, Admin.

| Méthode & chemin | Accès | Description |
|---|---|---|
| `POST /api/auth/register` | V | `{name,email,password(12+),role:inventor|investor|partner,acceptTerms,locale?}` → 201 `{status,redirect}` (limité : 20/h/IP) |
| `POST /api/auth/login` | V | `{email,password,next?}` → cookie + `{redirect}` ; 5 essais/15 min par compte+IP, 40/15 min par IP |
| `POST /api/auth/logout` | V/A | Détruit la session serveur |
| `GET /api/auth/me` | A | Utilisateur courant |
| `POST /api/auth/password` | A | Change le mot de passe, révoque les autres sessions |
| `POST /api/locale` | V | `{locale:fr|en}` (cookie + compte) |
| `GET/PUT /api/profile` | A | Profil de l'utilisateur **de la session** uniquement |
| `POST /api/profile/avatar` | A | multipart `file` (JPEG/PNG/WebP ≤ 5 Mo) → bucket public |
| `GET /api/inventions` | V | Recherche publique (publiées uniquement, champs publics) : `q,country,region,domain,stage,need,since,partnership,financing,license,sort(date|relevance|popularity),page,pageSize` |
| `POST /api/inventions` | I | Crée un brouillon |
| `GET/PUT/DELETE /api/inventions/{id}` | I propriétaire | Lecture/édition (publiée → remodération)/suppression (brouillon, refusée, archivée) |
| `POST /api/inventions/{id}/status` | I propriétaire | `{action:submit|archive|unarchive}` |
| `POST/PATCH/DELETE /api/inventions/{id}/media` | I propriétaire | Ajout image (multipart) ou `videoUrl` ; `PATCH {mediaId,action:"main"}` ; `DELETE ?mediaId=` |
| `POST/DELETE /api/inventions/{id}/documents` | I propriétaire | Document **privé** (PDF/image ≤ 10 Mo) ; `DELETE ?documentId=` |
| `GET /api/files/{document|verification|attachment}/{id}` | A autorisé | Seule porte d'accès aux fichiers privés (propriétaire / participant / admin audité / proposition acceptée) |
| `GET /media/{clé}` | V | Bucket public (images) |
| `POST /api/favorites` | A | `{inventionId}` bascule favori |
| `POST /api/interests` | F, P | `{inventionId,message?}` (unique par invention) |
| `POST /api/proposals` | F, P | `{inventionId,type,subject,description,amountUsd?,extra?}` |
| `PATCH /api/proposals/{id}` | parties | `{action:accept|reject|review|withdraw}` (destinataire : accept/reject/review ; auteur : withdraw) |
| `GET/POST /api/conversations` | A | Liste (`?q=`) / démarre (`{inventionId|userId, body}` selon règles) |
| `GET/POST /api/conversations/{id}` | participants | Fil (`?after=`) / message (multipart `body`,`file?`) |
| `POST /api/conversations/{id}/read` | participants | Accusé de lecture |
| `GET/POST /api/notifications` | A | Liste / marquer lu `{id?}` |
| `POST /api/verifications` | I, F, P | multipart `type,inventionId?,note?,files[]` ou `verificationId` (réponse à « info demandée ») |
| `POST /api/reports` | A | Signalement |
| `POST /api/contact` | V | Message de contact (5/h/IP) |
| `POST/PATCH /api/membership` | I | Paiement (501 sans prestataire) / renouvellement auto (501 + consentement) |
| `POST /api/webhooks/payments` | signature | HMAC `x-inventafrik-signature`, idempotent |
| `POST /api/cron/membership` | Bearer `CRON_SECRET` | Expire + alerte avant expiration |
| `PATCH /api/admin/users/{id}` | Admin | `suspend|reactivate|activate|set_role|notice` (pas sur soi-même) |
| `PATCH /api/admin/inventions/{id}` | Admin | `approve|reject(note requise)|unpublish` |
| `PATCH /api/admin/verifications/{id}` | Admin | `approve|reject|info|review` (+`adminNote`) |
| `PATCH /api/admin/reports/{id}` | Admin | `reviewing|resolved|dismissed|handled` |
| `PUT /api/admin/settings` | Admin | Règles configurables |
| `POST /api/admin/domains`, `PATCH …/{id}` | Admin | Domaines d'innovation |
| `POST /api/admin/contents`, `PATCH/DELETE …/{id}` | Admin | Pages, actualités, opportunités |
| `PUT/DELETE /api/admin/translations` | Admin | Surcharges de traduction |
| `POST /api/admin/memberships` | Admin | `grant|revoke` manuel (sans paiement fictif) |
| `GET /api/health` | V | Santé (base) |
