# Phase 16 — Pages légales et contact

Pages servies par le Worker dans l'interface publique (`worker/public-page.js`),
FR/EN, sans nouvel endpoint ni migration :

- `/conditions` (alias `/terms`) — Conditions d'utilisation
- `/confidentialite` (alias `/privacy`) — Politique de confidentialité
- `/mentions-legales` (alias `/legal-notice`) — Mentions légales
- `/contact` — Contact

Liens dans le pied de page de l'accueil et des pages légales. Case
d'acceptation obligatoire à l'inscription, avec liens vers les conditions et
la confidentialité ouverts dans un nouvel onglet (le formulaire n'est pas perdu).

## Origine des textes

Base reprise des textes de référence existants dans le dépôt Next.js
(`src/lib/i18n/fr.ts` / `en.ts`, clés `legal.terms.body` et
`legal.privacy.body`), complétée pour décrire le produit réel : approbation
manuelle des comptes, modération avant publication, description et photos
publiques visibles de tous après publication, documents privés lisibles par
l'administration pour la modération, favoris privés, aucune coordonnée
exposée avant acceptation d'un intérêt, messagerie sans accès admin au
contenu et non chiffrée de bout en bout, aucun paiement en ligne
actuellement, plateforme en développement. La mention « texte de référence à
faire valider par un conseil juridique » des textes d'origine est conservée et
affichée sur chaque page.

Mentions légales et contact sont rédigées nouvelles, honnêtes : aucune
coordonnée, entité ou domaine inventés.

## Contact : pas de formulaire

Choix assumé : aucun formulaire de contact tant qu'il n'y a pas de canal
réel derrière. Un faux envoi qui n'aboutit nulle part serait malhonnête, et
stocker des messages (table + écran admin) est une tranche à part si
Bonaventure la veut. La page explique que les coordonnées publiques seront
publiées au lancement et renvoie les membres vers leur espace utilisateur.

Les emplacements de configuration sont dans `worker/public-page.js`,
constante `PUBLIC_CONTACT` (entity, email, phone, address), vides et marqués
« À COMPLÉTER AVANT PRODUCTION ». Dès qu'ils sont remplis, la page Contact
les affiche.

## À fournir par Bonaventure avant production

1. **Entité éditrice** : dénomination exacte, forme juridique, pays et
   numéro d'immatriculation, adresse du siège, directeur de la publication.
2. **Coordonnées publiques** : e-mail de contact (et téléphone si souhaité),
   à saisir dans `PUBLIC_CONTACT`.
3. **Droit applicable** : pays dont la loi régit les conditions, juridiction
   compétente en cas de litige.
4. **Hébergeur** : coordonnées complètes à publier dans les mentions légales
   (infrastructure Cloudflare actuellement).
5. **Validation juridique** des textes par un conseil, notamment pour les
   pays d'activité visés et la protection des données personnelles.
6. Décision : formulaire de contact stocké (table + admin) ou simple
   publication des coordonnées au lancement.

## Tests

`tests/worker/phase16-legal.test.mjs` : routes FR/EN + CSP stricte, contenu
honnête FR/EN, absence de coordonnée/entité/domaine inventés, liens pied de
page, case d'acceptation à l'inscription, script inline valide, zéro
`innerHTML`.
