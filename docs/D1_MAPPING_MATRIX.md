# Matrice de correspondance — D1 InventAfrik / modèle Arena

Cette matrice est basée sur la définition SQL réellement lue dans `sqlite_master` de D1 staging et sur `src/db/schema.ts` du ZIP Arena. Elle est préparatoire : aucune migration n'est exécutée par ce document.

## Tables existantes D1 et correspondances

| Table D1 existante | Table Arena la plus proche | Écart principal à résoudre |
|---|---|---|
| `users` | `users` | D1 sépare les rôles ; `display_name`, `email_normalized`, `account_status` diffèrent des champs Arena `name`, `role`, `status`. Email et mot de passe peuvent être NULL en D1. |
| `user_roles` | aucune (role est sur `users`) | Modèle multi-rôle D1 à préserver ; le modèle Arena ne permet qu'un rôle unique. |
| `profiles` | `profiles` | Colonnes et noms différents ; D1 conserve les coordonnées, organisation, biographie, langue et avatar R2. |
| `inventor_profiles` | `profiles` (partiel) | Profil inventeur distinct en D1 ; Arena le fusionne dans `profiles`. |
| `investor_profiles` | `profiles` (partiel) | Préférences JSON et montants en centimes dans D1 ; Arena stocke des champs JSON/numériques dans `profiles`. |
| `partner_profiles` | `profiles` (partiel) | Services en JSON dans D1 ; Arena les stocke comme texte. |
| `invention_domains` | `domains` | D1 gère `parent_id` et `is_active`; Arena possède descriptions, icône et position. |
| `inventions` | `inventions` | Noms différents et champs divergents ; D1 n'a pas les booléens de besoins, mots-clés, ville, vues, `main_media_id` et plusieurs champs techniques Arena. |
| `invention_media` | `invention_media` | D1 impose type d'accès, bucket R2, object key, uploader, mime et taille ; Arena attend `storage_key`, `video_url`, `caption`, `position`. |
| `invention_needs` | champs de `inventions` | D1 normalise les besoins dans une table enfant ; Arena stocke des booléens/champs sur `inventions`. |
| `favorites` | `favorites` | Correspondance proche ; vérifier les identifiants et timestamps. |
| `expressions_of_interest` | `interests` | D1 utilise `investor_user_id`, statut et `updated_at`; Arena utilise `from_user_id` et pas de statut. |
| `proposals` | `proposals` | D1 ne prévoit pas `to_user_id`, `description`, `extra`; utilise `proposer_user_id`, `summary`, montant en cents. |
| `conversations` | `conversations` | D1 impose `created_by` et n'a pas `invention_id`; Arena lie optionnellement l'invention. |
| `conversation_members` | `conversation_participants` | Correspondance proche ; D1 possède `joined_at`. |
| `messages` | `messages` | D1 prévoit une pièce jointe intégrée et soft-delete ; Arena sépare `message_attachments`. Noms d'expéditeur différents. |
| `verification_requests` | `verifications` | D1 a un document privé et un seul `review_note`; Arena sépare les documents et plusieurs notes. Valeurs de statut différentes. |
| `ip_protection_records` | aucune | Table métier présente uniquement dans D1 ; à conserver. |
| `subscriptions` | `memberships` + `payments` (partiel) | D1 inclut prix fixe 5000 cents, provider/reference et `auto_renew=1` par défaut ; Arena sépare adhésion et paiement et désactive le renouvellement par défaut. Ne pas activer le renouvellement. |
| `moderation_actions` | `audit_logs` / `reports` (partiel) | Journal métier de modération D1 ; Arena ne possède pas de table équivalente dédiée. |
| `audit_logs` | `audit_logs` | Noms de colonnes et structure JSON différents. |
| `schema_migrations` | aucune | Métadonnées de migration D1 ; à conserver. |

## Tables Arena absentes du D1 actuel

`sessions`, `rate_limits`, `invention_documents`, `invention_views`, `message_attachments`, `notifications`, `payments`, `payment_events`, `reports`, `contact_messages`, `settings`, `contents`, `translation_overrides`.

Ces tables ne doivent pas être créées automatiquement avant d'avoir déterminé si le besoin peut être satisfait par une structure D1 existante et défini les règles de confidentialité, de rétention et de suppression.

## Conséquences de conception

1. Le schéma Arena ne peut pas être pointé directement vers D1 : ce serait incompatible même si les noms de tables semblaient correspondre.
2. Les statuts et contraintes ne sont pas équivalents. Les conversions doivent être explicites et testées.
3. Les montants financiers doivent rester en centimes entiers (USD cents) et non être convertis implicitement depuis des `numeric` décimaux.
4. Les médias doivent toujours porter `bucket_name`, `object_key`, `access_level` et `uploaded_by` ; les documents privés doivent rester non publics.
5. Les rôles doivent être gérés via `user_roles` et non en supposant un unique `users.role`.
6. Le tarif d'adhésion D1 est contraint à 5000 cents ; la logique métier et le paramétrage d'adhésion Arena doivent être réconciliés avant de permettre une activation.
7. L'auto-renouvellement D1 a un défaut à `1`. Cette valeur de schéma ne constitue pas un consentement utilisateur ; le comportement applicatif doit forcer `0` tant qu'un consentement explicite et un prestataire opérationnel n'existent pas.

## Décision recommandée

Réécrire l'accès DB de l'application pour cibler le modèle D1 existant, plutôt que d'ajouter une deuxième copie complète des tables Arena. Les ajouts nécessaires seront documentés dans une migration additive, après validation sur une base de test et sauvegarde du staging. Ne jamais utiliser `drizzle-kit push` contre ce D1.
