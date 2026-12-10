# Architecture & décisions

## Étape 1 — Analyse et décisions

### Points nécessitant une décision (avec ma recommandation appliquée)

| # | Sujet | Décision prise | Pourquoi / impact |
|---|---|---|---|
| 1 | Stack vs Cloudflare Workers/D1/R2 | Next.js + Drizzle + PostgreSQL, accès aux services derrière des abstractions | Seul environnement disponible ; aucun accès Cloudflare. Voir `CLOUDFLARE.md` pour le portage. |
| 2 | 22 tables D1 existantes | Schéma autonome, additif, aucune opération sur D1 | Schéma D1 inconnu. Réconciliation guidée, jamais destructive. |
| 3 | Valeurs d'énumération | Colonnes `TEXT` + contraintes `CHECK` (pas d'`ENUM` Postgres) | Portable vers SQLite/D1 ; ajout de valeurs sans `ALTER TYPE`. |
| 4 | Règle d'accès selon adhésion | Paramètre `inventor_membership_required_to_publish` (défaut : `false`) | Le cahier des charges interdit d'inventer la règle. |
| 5 | Validation des comptes partenaires | Paramètre `partner_requires_approval` (défaut : `true`) → statut `pending` | « Selon les conditions définies par l'administration ». |
| 6 | Accès aux documents privés d'une invention | Propriétaire, admin (journalisé) et auteur d'une **proposition acceptée** | Concilie confidentialité et utilité de la mise en relation. |
| 7 | Modération des modifications | Une invention publiée modifiée repasse en modération (paramètre `moderate_edits`) | Empêche le « bait-and-switch ». |
| 8 | Vidéos | Liens YouTube (nocookie) / Vimeo seulement | Pas de transcodage ni d'hébergement vidéo coûteux. |
| 9 | Popularité | `vues + 5×favoris + 10×intérêts`, mesurés en base | « Popularité mesurée réellement ». |
| 10 | Visibilité du nom de l'inventeur | `profiles.show_name` (défaut `false`) pour les visiteurs ; visible aux connectés | « Selon ses paramètres de visibilité ». |
| 11 | Supervision admin des échanges | Messages et pièces jointes **inaccessibles à l'admin** ; propositions : métadonnées seulement | « Sans accéder arbitrairement aux contenus confidentiels ». |
| 12 | Suppression de compte / RGPD | Non implémentée (demande via Contact) | À spécifier (durées de conservation). |

### Architecture logique

```
Navigateur ──► Next.js (App Router)
                ├─ Server Components : pages (lecture DB directe, contrôles de rôle/propriété dans les requêtes)
                ├─ Route Handlers /api : publicRoute() / authRoute(roles) → origine, session, rôle, Zod, erreurs i18n
                └─ lib/* : services (audit, notifications, règles), catalog, messaging, payments, storage
                         │
                         ├─ PostgreSQL (Drizzle)     ← remplaçable par D1 (drizzle-orm/d1)
                         ├─ StorageDriver public/private ← local | R2
                         └─ PaymentProvider (registre vide) + webhook HMAC idempotent
```

* **Un seul point d'entrée API** (`src/lib/api.ts`) : contrôle d'origine pour les méthodes non sûres, résolution de session **à chaque requête**, contrôle de rôle, traduction des erreurs, aucune fuite d'exception.
* **Anti-IDOR** : l'identité vient toujours de la session, jamais du corps de requête ; les ressources d'autrui répondent **404**.
* **Notifications** : stockées `type + params`, traduites au rendu → réutilisables pour l'e-mail (liste `dispatchers`).
* **Journal d'audit** : connexions (réussies/échouées/bloquées), inscriptions, toute action admin, accès admin aux fichiers privés, webhooks.

### Modèle de données (28 tables) — voir `src/db/schema.ts`

Identité : `users`, `sessions`, `rate_limits`, `profiles` · Catalogue : `domains`, `inventions`, `invention_media`, `invention_documents`, `invention_views`, `favorites` · Mise en relation : `interests`, `proposals`, `conversations`, `conversation_participants`, `messages`, `message_attachments`, `notifications` · Confiance : `verifications`, `verification_documents` · Argent : `memberships`, `payments`, `payment_events` · Gouvernance : `reports`, `contact_messages`, `audit_logs`, `settings`, `contents`, `translation_overrides`.

Index : e-mail unique, `(role,status)`, `(status,published_at)`, `(country,stage,domain)`, propriétaire, favoris, messages `(conversation, date)`, notifications `(user, lu, date)`, audit (date/acteur/action), paiements `(provider, référence)` unique, `payment_events (provider, event_id)` unique (idempotence).

Migrations : `drizzle/0000_inventafrik_init.sql` (création initiale, **uniquement additive**). Les évolutions futures : `npx drizzle-kit generate` → nouveaux fichiers versionnés, jamais de `DROP`.

### Limites connues

* La recherche textuelle utilise `ILIKE` (suffisant à l'échelle MVP) ; prévoir FTS (`tsvector`/FTS5) au-delà de quelques dizaines de milliers de fiches.
* Les statistiques admin sont calculées à la volée (pas de cache).
* Pas de file d'attente d'e-mails ni de temps réel (la messagerie interroge toutes les 8 s quand l'onglet est visible).
