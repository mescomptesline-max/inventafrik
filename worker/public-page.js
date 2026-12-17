// Public + inventor interface (phase 12, homepage enriched in phase 13),
// served by the Worker itself at
// GET /, /inscription, /connexion, /mon-espace (single-page app, same origin).
//
// No new endpoint, no migration: the page uses the existing JSON API
// (catalogue, domains, register, login, /me, profile, my/inventions, media)
// with the HttpOnly session cookie. Accounts start "pending" and need manual
// admin approval before login (phase 8 rule); the page says so honestly.
// Phase 15: matching (favorites, interests, messaging, notifications)
// via worker/connections.js; no email channel yet.
//
// Security mirrors /admin: strict CSP with per-response nonce, no-store,
// noindex (staging), frame-ancestors 'none'. All API/user data is rendered
// with textContent/createElement only — never innerHTML. The password is
// sent once to the API and never stored.

const STRINGS = {
  fr: {
    title: "InventAfrik — Inventeurs, investisseurs, partenaires",
    home: "Accueil", catalogue: "Catalogue", login: "Se connecter", logout: "Déconnexion",
    register: "S'inscrire", mySpace: "Mon espace", admin: "Admin",
    heroTitle: "Les inventions africaines, connectées au monde.",
    heroText: "InventAfrik connecte les inventeurs africains aux investisseurs et partenaires qui peuvent faire grandir leurs inventions, partout sur le continent.",
    roleInventor: "Inventeur", roleInvestor: "Investisseur", rolePartner: "Partenaire",
    roleInventorText: "Présente ton invention, protège tes documents, sois publié après modération.",
    roleInvestorText: "Découvre les inventions publiées et prépare tes prochains investissements.",
    rolePartnerText: "Apporte ton expertise aux inventeurs de tout le continent.",
    join: "Rejoindre",
    slogan: "Connecter les inventeurs africains !",
    heroBadge: "Plateforme panafricaine d'innovation",
    ctaInventor: "Je suis inventeur", ctaInvestor: "Je suis investisseur",
    ctaCatalogue: "Découvrir les inventions",
    trustApproval: "Comptes approuvés manuellement",
    trustPrivate: "Documents privés protégés",
    trustModeration: "Inventions modérées avant publication",
    statInventions: "inventions publiées", statDomains: "domaines d'innovation",
    statRoles: "types de profils",
    domainsTitle: "Explorer par domaine",
    domainsText: "Choisis un domaine pour filtrer les inventions publiées.",
    howTitle: "Comment ça marche",
    step1Title: "Crée ton compte",
    step1Text: "Inventeur, investisseur ou partenaire. Chaque demande est approuvée manuellement.",
    step2Title: "Présente ou découvre",
    step2Text: "L'inventeur dépose son invention et ses documents. L'investisseur explore le catalogue publié.",
    step3Title: "Avancez ensemble",
    step3Text: "Après modération, l'invention devient visible et la mise en relation peut commencer.",
    rolesTitle: "Une place pour chaque acteur",
    catalogueTitle: "Inventions publiées",
    catalogueText: "Des solutions africaines, du concept au produit prêt pour le marché.",
    discover: "Découvrir",
    finalTitle: "Ton invention mérite d'être vue.",
    finalText: "Rejoins InventAfrik et présente ta solution aux investisseurs et partenaires du continent.",
    footerText: "InventAfrik connecte les inventeurs africains au monde.",
    footerNote: "Plateforme en développement, comptes approuvés manuellement.",
    legalTerms: "Conditions d'utilisation", legalPrivacy: "Confidentialité",
    legalNotice: "Mentions légales", contact: "Contact",
    acceptTermsA: "J'accepte les ", acceptTermsB: " et la ",
    acceptRequired: "Tu dois accepter les conditions d'utilisation et la politique de confidentialité pour envoyer ta demande.",
    legalDraftNote: "Texte de référence, à faire valider par un conseil juridique avant la mise en production.",
    searchPh: "Rechercher une invention…", allDomains: "Tous les domaines", search: "Rechercher",
    loading: "Chargement…", emptyCatalogue: "Aucune invention publiée pour le moment.",
    loadMore: "Charger plus", back: "Retour au catalogue",
    summary: "Résumé", description: "Description complète", problem: "Problème", solution: "Solution",
    registerTitle: "Créer mon compte",
    registerNote: "Chaque compte est approuvé manuellement par l'administration avant la première connexion. Tu ne pourras pas te connecter tant que ton compte n'est pas approuvé.",
    role: "Je suis…", name: "Nom complet", email: "E-mail", password: "Mot de passe",
    passwordHint: "12 caractères minimum, lettres et chiffres.",
    passwordConfirm: "Confirmer le mot de passe",
    country: "Pays", chooseCountry: "Choisir un pays", city: "Ville (optionnel)",
    organization: "Organisation (optionnel)", professionalTitle: "Titre professionnel (optionnel)",
    investorType: "Type d'investisseur (optionnel)", partnerType: "Type de partenaire (optionnel)",
    createAccount: "Envoyer ma demande",
    registeredOk: "Demande reçue. Ton compte est en attente d'approbation manuelle : tu pourras te connecter dès qu'il sera approuvé.",
    loginTitle: "Connexion", noAccount: "Pas encore de compte ? S'inscrire",
    haveAccount: "Déjà un compte ? Se connecter",
    pendingMsg: "Ton compte est en attente d'approbation manuelle. Tu pourras te connecter dès qu'il sera approuvé.",
    suspendedMsg: "Ton compte est suspendu. Contacte l'administration.",
    rejectedMsg: "Ta demande de compte n'a pas été approuvée.",
    closedMsg: "Ce compte est fermé.",
    hello: "Bonjour", profile: "Mon profil", saveProfile: "Enregistrer le profil",
    biography: "Présentation (optionnel)",
    matchingSoon: "La mise en relation avec les inventeurs arrive dans la prochaine étape. En attendant, explore le catalogue des inventions publiées.",
    seeCatalogue: "Voir le catalogue",
    favAdd: "Ajouter aux favoris", favRemove: "Retirer des favoris", myFavorites: "Mes favoris",
    emptyFavorites: "Aucun favori pour le moment. Explore le catalogue et ajoute les inventions qui t'intéressent.",
    interestTitle: "Manifester mon intérêt",
    interestHint: "L'inventeur verra ton nom, ton rôle et ton pays. Aucune coordonnée n'est partagée avant son acceptation.",
    interestMessage: "Message d'introduction (optionnel, 1 000 caractères max)",
    interestSend: "Envoyer ma demande", interestSent: "Demande envoyée. L'inventeur peut l'accepter ou la refuser.",
    interestStatus: { submitted: "En attente", viewed: "Vue", accepted: "Acceptée", declined: "Refusée", withdrawn: "Retirée" },
    loginToConnect: "Connecte-toi pour ajouter un favori ou manifester ton intérêt.",
    ownInvention: "C'est ton invention.",
    myInterestsSent: "Mes demandes envoyées", emptyInterestsSent: "Aucune demande envoyée pour le moment.",
    interestsReceived: "Demandes reçues", emptyInterestsReceived: "Aucune demande reçue pour le moment.",
    accept: "Accepter", decline: "Refuser", withdraw: "Retirer ma demande",
    openConversation: "Ouvrir la discussion", myConversations: "Mes discussions",
    emptyConversations: "Aucune discussion pour le moment. Une discussion s'ouvre quand une demande est acceptée.",
    notifications: "Notifications", emptyNotifications: "Aucune notification.",
    markAllRead: "Tout marquer comme lu", unread: "non lues",
    notifText: { interest_received: "a manifesté un intérêt pour", interest_accepted: "a accepté ta demande pour", interest_declined: "a refusé ta demande pour", message_received: "t'a envoyé un message au sujet de" },
    messagePh: "Écris ton message…", send: "Envoyer", block: "Bloquer", blockedNote: "Discussion bloquée : plus aucun message ne peut être envoyé.",
    you: "Toi", backToSpace: "Retour à mon espace",

    myInventions: "Mes inventions", newInvention: "Nouvelle invention",
    emptyMine: "Aucune invention ici pour le moment.",
    statuses: { all: "Toutes", draft: "Brouillons", pending_review: "En modération", published: "Publiées", rejected: "Refusées" },
    statusOne: { draft: "Brouillon", pending_review: "En modération", published: "Publiée", rejected: "Refusée", archived: "Archivée" },
    edit: "Ouvrir", editorNew: "Nouvelle invention", editorEdit: "Mon invention",
    fTitle: "Titre (3 à 160 caractères)", fSummary: "Résumé public (20 à 600 caractères)",
    fDescription: "Description complète (50 à 10 000 caractères)",
    fProblem: "Problème résolu (optionnel)", fSolution: "Ta solution (optionnel)",
    fDomain: "Domaine", chooseDomain: "Choisir un domaine", fStage: "Stade",
    chooseStage: "Choisir un stade",
    stages: { concept: "Concept", prototype: "Prototype", tested: "Testé", market_ready: "Prêt pour le marché", commercialized: "Commercialisé" },
    saveDraft: "Enregistrer le brouillon", saved: "Brouillon enregistré.",
    deleteInvention: "Supprimer", confirmQ: "Confirmer ?", cancel: "Annuler",
    media: "Photos et documents",
    mediaHint: "Photos publiques : JPEG, PNG ou WebP, 5 Mo max. Documents privés : PDF ou image, 10 Mo max. 12 fichiers max par invention.",
    mediaSaveFirst: "Enregistre d'abord le brouillon pour ajouter des photos et documents.",
    publicPhoto: "Photo publique", privateDoc: "Document privé",
    addFile: "Ajouter le fichier", noMedia: "Aucun fichier joint.",
    openDoc: "Ouvrir", remove: "Retirer",
    rejectionReason: "Motif du refus de la modération",
    lockedPending: "En modération : modification verrouillée jusqu'à la décision.",
    lockedPublished: "Publiée : modification verrouillée. Elle est visible dans le catalogue.",
    warnTitle: "Avant de soumettre, lis bien :",
    warnPublic: "Après publication, la description complète et les photos publiques seront visibles de tous, sans connexion.",
    warnPrivate: "Les documents privés restent invisibles du public, mais l'administration peut les lire pour la modération.",
    warnAck: "Je comprends et je soumets mon invention à la modération.",
    submit: "Soumettre à la modération",
    submittedOk: "Invention soumise. Elle apparaîtra au catalogue après validation de la modération.",
    needSaveFirst: "Enregistre tes modifications avant de soumettre.",
    done: "Fait.",
    roles: { inventor: "Inventeur", investor: "Investisseur", partner: "Partenaire", admin: "Admin" },
    fields: { title: "titre", summary: "résumé", description: "description", problem: "problème", solution: "solution", domainId: "domaine", countryCode: "pays", stage: "stade" },
    errors: {
      invalid_credentials: "E-mail ou mot de passe incorrect.",
      too_many_attempts: "Trop de tentatives. Réessaie dans 15 minutes.",
      unauthorized: "Session expirée. Reconnecte-toi.",
      invalid_registration_data: "Vérifie les champs : nom, e-mail valide, rôle, mot de passe de 12 caractères minimum avec lettres et chiffres.",
      email_already_registered: "Un compte existe déjà avec cet e-mail.",
      password_mismatch: "Les mots de passe ne correspondent pas.",
      invalid_invention_data: "Certains champs sont invalides",
      invention_incomplete: "Pour soumettre, il faut compléter",
      invention_locked: "Cette invention est verrouillée dans son statut actuel.",
      invention_not_found: "Invention introuvable.",
      invalid_status_transition: "Statut déjà changé. Liste actualisée.",
      account_not_active: "Ton compte n'est pas actif.",
      inventor_required: "Espace réservé aux inventeurs.",
      unsupported_media_type: "Type de fichier refusé. Photos publiques : JPEG, PNG, WebP. Documents privés : PDF ou image.",
      file_signature_mismatch: "Le contenu du fichier ne correspond pas à son type déclaré.",
      file_too_large: "Fichier trop lourd (photo 5 Mo max, document 10 Mo max).",
      empty_file: "Fichier vide.",
      file_required: "Choisis un fichier.",
      media_limit_reached: "Limite de 12 fichiers atteinte pour cette invention.",
      rate_limited: "Trop d'envois. Réessaie dans quelques minutes.",
      media_not_found: "Fichier introuvable.",
      not_found: "Introuvable.",
      network: "Réseau indisponible. Réessaie.",
      interest_already_exists: "Tu as déjà une demande en cours pour cette invention.",
      investor_or_partner_required: "Seuls les investisseurs et partenaires peuvent manifester un intérêt.",
      own_invention: "C'est ton invention.",
      conversation_blocked: "Cette discussion est bloquée.",
      invalid_message: "Message vide ou trop long.",
      message_too_long: "Message trop long (1 000 caractères max).",
      generic: "Une erreur est survenue. Réessaie.",
    },
  },
  en: {
    title: "InventAfrik — Inventors, investors, partners",
    home: "Home", catalogue: "Catalogue", login: "Sign in", logout: "Sign out",
    register: "Sign up", mySpace: "My space", admin: "Admin",
    heroTitle: "African inventions, connected to the world.",
    heroText: "InventAfrik connects African inventors with the investors and partners who can help their inventions grow, across the continent.",
    roleInventor: "Inventor", roleInvestor: "Investor", rolePartner: "Partner",
    roleInventorText: "Present your invention, protect your documents, get published after moderation.",
    roleInvestorText: "Discover published inventions and prepare your next investments.",
    rolePartnerText: "Bring your expertise to inventors across the continent.",
    join: "Join",
    slogan: "Connecting African Inventors!",
    heroBadge: "Pan-African innovation platform",
    ctaInventor: "I am an inventor", ctaInvestor: "I am an investor",
    ctaCatalogue: "Discover inventions",
    trustApproval: "Manually approved accounts",
    trustPrivate: "Protected private documents",
    trustModeration: "Inventions moderated before publication",
    statInventions: "published inventions", statDomains: "innovation domains",
    statRoles: "profile types",
    domainsTitle: "Explore by domain",
    domainsText: "Choose a domain to filter published inventions.",
    howTitle: "How it works",
    step1Title: "Create your account",
    step1Text: "Inventor, investor or partner. Every request is manually approved.",
    step2Title: "Present or discover",
    step2Text: "Inventors submit their invention and documents. Investors explore the published catalogue.",
    step3Title: "Move forward together",
    step3Text: "After moderation, the invention becomes visible and matching can begin.",
    rolesTitle: "A place for every actor",
    catalogueTitle: "Published inventions",
    catalogueText: "African solutions, from concept to market-ready product.",
    discover: "Discover",
    finalTitle: "Your invention deserves to be seen.",
    finalText: "Join InventAfrik and present your solution to investors and partners across the continent.",
    footerText: "InventAfrik connects African inventors to the world.",
    footerNote: "Platform in development, accounts manually approved.",
    legalTerms: "Terms of use", legalPrivacy: "Privacy policy",
    legalNotice: "Legal notice", contact: "Contact",
    acceptTermsA: "I accept the ", acceptTermsB: " and the ",
    acceptRequired: "You must accept the terms of use and the privacy policy to send your request.",
    legalDraftNote: "Reference text, to be validated by legal counsel before going to production.",
    searchPh: "Search an invention…", allDomains: "All domains", search: "Search",
    loading: "Loading…", emptyCatalogue: "No published invention yet.",
    loadMore: "Load more", back: "Back to catalogue",
    summary: "Summary", description: "Full description", problem: "Problem", solution: "Solution",
    registerTitle: "Create my account",
    registerNote: "Every account is manually approved by the administration before the first sign-in. You will not be able to sign in until your account is approved.",
    role: "I am…", name: "Full name", email: "Email", password: "Password",
    passwordHint: "At least 12 characters, letters and digits.",
    passwordConfirm: "Confirm password",
    country: "Country", chooseCountry: "Choose a country", city: "City (optional)",
    organization: "Organisation (optional)", professionalTitle: "Professional title (optional)",
    investorType: "Investor type (optional)", partnerType: "Partner type (optional)",
    createAccount: "Send my request",
    registeredOk: "Request received. Your account is awaiting manual approval: you will be able to sign in once it is approved.",
    loginTitle: "Sign in", noAccount: "No account yet? Sign up",
    haveAccount: "Already have an account? Sign in",
    pendingMsg: "Your account is awaiting manual approval. You will be able to sign in once it is approved.",
    suspendedMsg: "Your account is suspended. Contact the administration.",
    rejectedMsg: "Your account request was not approved.",
    closedMsg: "This account is closed.",
    hello: "Hello", profile: "My profile", saveProfile: "Save profile",
    biography: "About (optional)",
    matchingSoon: "Matching with inventors comes in the next step. Meanwhile, explore the catalogue of published inventions.",
    seeCatalogue: "See the catalogue",
    favAdd: "Add to favorites", favRemove: "Remove from favorites", myFavorites: "My favorites",
    emptyFavorites: "No favorites yet. Explore the catalogue and save the inventions you like.",
    interestTitle: "Express my interest",
    interestHint: "The inventor will see your name, role and country. No contact details are shared before acceptance.",
    interestMessage: "Introduction message (optional, 1,000 characters max)",
    interestSend: "Send my request", interestSent: "Request sent. The inventor can accept or decline it.",
    interestStatus: { submitted: "Pending", viewed: "Viewed", accepted: "Accepted", declined: "Declined", withdrawn: "Withdrawn" },
    loginToConnect: "Sign in to save a favorite or express your interest.",
    ownInvention: "This is your invention.",
    myInterestsSent: "My sent requests", emptyInterestsSent: "No request sent yet.",
    interestsReceived: "Received requests", emptyInterestsReceived: "No request received yet.",
    accept: "Accept", decline: "Decline", withdraw: "Withdraw my request",
    openConversation: "Open conversation", myConversations: "My conversations",
    emptyConversations: "No conversation yet. A conversation opens when a request is accepted.",
    notifications: "Notifications", emptyNotifications: "No notifications.",
    markAllRead: "Mark all as read", unread: "unread",
    notifText: { interest_received: "expressed interest in", interest_accepted: "accepted your request for", interest_declined: "declined your request for", message_received: "sent you a message about" },
    messagePh: "Write your message…", send: "Send", block: "Block", blockedNote: "Conversation blocked: no more messages can be sent.",
    you: "You", backToSpace: "Back to my space",

    myInventions: "My inventions", newInvention: "New invention",
    emptyMine: "No invention here yet.",
    statuses: { all: "All", draft: "Drafts", pending_review: "In moderation", published: "Published", rejected: "Rejected" },
    statusOne: { draft: "Draft", pending_review: "In moderation", published: "Published", rejected: "Rejected", archived: "Archived" },
    edit: "Open", editorNew: "New invention", editorEdit: "My invention",
    fTitle: "Title (3 to 160 characters)", fSummary: "Public summary (20 to 600 characters)",
    fDescription: "Full description (50 to 10,000 characters)",
    fProblem: "Problem solved (optional)", fSolution: "Your solution (optional)",
    fDomain: "Domain", chooseDomain: "Choose a domain", fStage: "Stage",
    chooseStage: "Choose a stage",
    stages: { concept: "Concept", prototype: "Prototype", tested: "Tested", market_ready: "Market ready", commercialized: "Commercialized" },
    saveDraft: "Save draft", saved: "Draft saved.",
    deleteInvention: "Delete", confirmQ: "Confirm?", cancel: "Cancel",
    media: "Photos and documents",
    mediaHint: "Public photos: JPEG, PNG or WebP, 5 MB max. Private documents: PDF or image, 10 MB max. 12 files max per invention.",
    mediaSaveFirst: "Save the draft first to add photos and documents.",
    publicPhoto: "Public photo", privateDoc: "Private document",
    addFile: "Add file", noMedia: "No file attached.",
    openDoc: "Open", remove: "Remove",
    rejectionReason: "Moderation rejection reason",
    lockedPending: "In moderation: editing locked until the decision.",
    lockedPublished: "Published: editing locked. It is visible in the catalogue.",
    warnTitle: "Before submitting, read carefully:",
    warnPublic: "After publication, the full description and public photos will be visible to everyone, without sign-in.",
    warnPrivate: "Private documents stay hidden from the public, but the administration can read them for moderation.",
    warnAck: "I understand and I submit my invention to moderation.",
    submit: "Submit to moderation",
    submittedOk: "Invention submitted. It will appear in the catalogue after moderation approval.",
    needSaveFirst: "Save your changes before submitting.",
    done: "Done.",
    roles: { inventor: "Inventor", investor: "Investor", partner: "Partner", admin: "Admin" },
    fields: { title: "title", summary: "summary", description: "description", problem: "problem", solution: "solution", domainId: "domain", countryCode: "country", stage: "stage" },
    errors: {
      invalid_credentials: "Wrong email or password.",
      too_many_attempts: "Too many attempts. Try again in 15 minutes.",
      unauthorized: "Session expired. Sign in again.",
      invalid_registration_data: "Check the fields: name, valid email, role, password of at least 12 characters with letters and digits.",
      email_already_registered: "An account already exists with this email.",
      password_mismatch: "Passwords do not match.",
      invalid_invention_data: "Some fields are invalid",
      invention_incomplete: "To submit, complete",
      invention_locked: "This invention is locked in its current status.",
      invention_not_found: "Invention not found.",
      invalid_status_transition: "Status already changed. List refreshed.",
      account_not_active: "Your account is not active.",
      inventor_required: "Inventor space only.",
      unsupported_media_type: "File type refused. Public photos: JPEG, PNG, WebP. Private documents: PDF or image.",
      file_signature_mismatch: "File content does not match its declared type.",
      file_too_large: "File too large (photo 5 MB max, document 10 MB max).",
      empty_file: "Empty file.",
      file_required: "Choose a file.",
      media_limit_reached: "Limit of 12 files reached for this invention.",
      rate_limited: "Too many uploads. Try again in a few minutes.",
      media_not_found: "File not found.",
      not_found: "Not found.",
      network: "Network unavailable. Try again.",
      interest_already_exists: "You already have a pending request for this invention.",
      investor_or_partner_required: "Only investors and partners can express interest.",
      own_invention: "This is your invention.",
      conversation_blocked: "This conversation is blocked.",
      invalid_message: "Empty or too long message.",
      message_too_long: "Message too long (1,000 characters max).",
      generic: "Something went wrong. Try again.",
    },
  },
};

// African countries (ISO code, FR name, EN name) for the country selects.
const COUNTRIES = "DZ:Algérie:Algeria;AO:Angola:Angola;BJ:Bénin:Benin;BW:Botswana:Botswana;BF:Burkina Faso:Burkina Faso;BI:Burundi:Burundi;CV:Cabo Verde:Cabo Verde;CM:Cameroun:Cameroon;CF:Centrafrique:Central African Republic;TD:Tchad:Chad;KM:Comores:Comoros;CG:Congo:Congo;CD:RD Congo:DR Congo;CI:Côte d'Ivoire:Ivory Coast;DJ:Djibouti:Djibouti;EG:Égypte:Egypt;GQ:Guinée équatoriale:Equatorial Guinea;ER:Érythrée:Eritrea;SZ:Eswatini:Eswatini;ET:Éthiopie:Ethiopia;GA:Gabon:Gabon;GM:Gambie:Gambia;GH:Ghana:Ghana;GN:Guinée:Guinea;GW:Guinée-Bissau:Guinea-Bissau;KE:Kenya:Kenya;LS:Lesotho:Lesotho;LR:Libéria:Liberia;LY:Libye:Libya;MG:Madagascar:Madagascar;MW:Malawi:Malawi;ML:Mali:Mali;MR:Mauritanie:Mauritania;MU:Maurice:Mauritius;MA:Maroc:Morocco;MZ:Mozambique:Mozambique;NA:Namibie:Namibia;NE:Niger:Niger;NG:Nigéria:Nigeria;RW:Rwanda:Rwanda;ST:Sao Tomé-et-Principe:Sao Tome and Principe;SN:Sénégal:Senegal;SC:Seychelles:Seychelles;SL:Sierra Leone:Sierra Leone;SO:Somalie:Somalia;ZA:Afrique du Sud:South Africa;SS:Soudan du Sud:South Sudan;SD:Soudan:Sudan;TZ:Tanzanie:Tanzania;TG:Togo:Togo;TN:Tunisie:Tunisia;UG:Ouganda:Uganda;ZM:Zambie:Zambia;ZW:Zimbabwe:Zimbabwe";

// Legal + contact pages (phase 16). Base texts reused from the Next.js
// reference i18n (legal.terms.body / legal.privacy.body, FR and EN) and
// completed to match the real Worker product. No invented contact detail:
// PUBLIC_CONTACT stays empty until Bonaventure provides the real entity and
// coordinates before production; the contact page says so honestly and
// there is deliberately no contact form (no fake send, nothing stored).
const PUBLIC_CONTACT = {
  entity: "", // À COMPLÉTER AVANT PRODUCTION : entité éditrice
  email: "", // À COMPLÉTER AVANT PRODUCTION : e-mail public de contact
  phone: "", // À COMPLÉTER AVANT PRODUCTION : téléphone public (optionnel)
  address: "", // À COMPLÉTER AVANT PRODUCTION : adresse postale
};
const LEGAL_PAGES = {
  fr: {
    terms: { title: "Conditions d'utilisation", sections: [
      ["1. Objet", "InventAfrik est une plateforme panafricaine qui met en relation inventeurs, investisseurs et partenaires autour des inventions africaines. La plateforme est en développement : certaines fonctions peuvent évoluer, être limitées ou temporairement indisponibles."],
      ["2. Comptes", "Chaque compte (inventeur, investisseur ou partenaire) est approuvé manuellement par l'administration avant la première connexion. En créant un compte, tu t'engages à fournir des informations exactes et à respecter les droits de tiers. L'administration peut refuser une demande, suspendre ou fermer un compte en cas de manquement."],
      ["3. Inventions et publication", "Chaque invention est modérée avant publication. Après publication, le titre, le résumé, la description complète et les photos publiques sont visibles de tous, sans connexion. Les inventeurs restent seuls responsables du contenu publié. La publication sur InventAfrik ne constitue pas, à elle seule, une protection juridique de l'invention : il appartient à l'inventeur de protéger ses droits avant toute divulgation."],
      ["4. Documents privés", "Les documents privés joints à une invention restent invisibles du public. L'administration peut les lire pour la modération. Ne dépose pas un document que tu ne veux pas montrer à l'administration."],
      ["5. Mise en relation", "Les favoris sont privés. Quand un investisseur ou un partenaire manifeste un intérêt, l'inventeur voit son nom, son rôle et son pays ; aucune coordonnée n'est partagée avant l'acceptation de l'inventeur. La messagerie ne s'ouvre qu'après acceptation, entre les deux parties. L'administration n'a pas accès au contenu des messages. Les échanges et propositions entre membres n'engagent pas InventAfrik, qui n'est partie à aucun contrat conclu entre membres."],
      ["6. Paiement", "Aucun paiement en ligne n'est proposé actuellement sur la plateforme. Si un paiement t'est demandé au nom d'InventAfrik en dehors de la plateforme, considère-le comme suspect."],
      ["7. Modération", "InventAfrik se réserve le droit de modérer, refuser ou retirer tout contenu, et de suspendre tout compte en cas de manquement aux présentes conditions."],
      ["8. Évolution des conditions", "Ces conditions peuvent évoluer avec la plateforme. La version publiée sur cette page est celle qui s'applique."],
    ]},
    privacy: { title: "Politique de confidentialité", sections: [
      ["1. Données collectées", "InventAfrik collecte uniquement les données nécessaires au fonctionnement de la plateforme : informations de compte et de profil, inventions et fichiers déposés, favoris, manifestations d'intérêt, messages, notifications, et journaux techniques et d'audit des actions sensibles."],
      ["2. Ce qui est public, ce qui ne l'est pas", "Après modération et publication, une invention (titre, résumé, description complète, photos publiques) est visible de tous. Les favoris sont privés. Avant l'acceptation d'une manifestation d'intérêt, aucune coordonnée (e-mail, téléphone, ville, organisation) n'est exposée à l'autre partie. Les documents privés sont invisibles du public mais lisibles par l'administration pour la modération."],
      ["3. Messages", "Les messages sont visibles par les deux parties de la discussion. L'administration n'a pas accès à leur contenu. Ils ne sont pas chiffrés de bout en bout : ne partage pas d'informations sensibles que tu ne veux pas voir stockées sur la plateforme."],
      ["4. Mots de passe et cookies", "Les mots de passe sont stockés sous forme hachée, jamais en clair. Le cookie de session est strictement nécessaire à la connexion ; la préférence de langue est stockée dans ton navigateur. Aucun cookie publicitaire n'est utilisé."],
      ["5. Partage", "InventAfrik ne vend pas tes données. Elles sont hébergées chez le prestataire d'hébergement de la plateforme et ne sont partagées avec d'autres membres que dans les cas décrits ci-dessus (invention publiée, intérêt accepté)."],
      ["6. Tes droits", "Tu peux demander l'accès, la rectification ou la suppression de tes données. Les coordonnées publiques de contact seront publiées sur la page Contact au lancement ; en attendant, les membres peuvent passer par leur espace utilisateur."],
    ]},
    notice: { title: "Mentions légales", sections: [
      ["Éditeur", "Plateforme en développement. L'identité complète de l'entité éditrice (dénomination, forme juridique, immatriculation, adresse, directeur de la publication) sera publiée ici avant la mise en production."],
      ["Hébergement", "La plateforme est hébergée sur l'infrastructure Cloudflare. Les coordonnées complètes de l'hébergeur seront publiées ici avant la mise en production."],
      ["Propriété intellectuelle", "Les inventions, textes, photos et documents publiés par les membres restent la propriété de leurs auteurs. Le nom et le logo InventAfrik ne peuvent pas être réutilisés sans autorisation."],
      ["Accès", "L'accès aux fonctions membres est réservé aux comptes approuvés manuellement par l'administration."],
    ]},
    contact: { title: "Contact", sections: [
      ["Coordonnées publiques", "Les coordonnées publiques d'InventAfrik (e-mail, téléphone, adresse) seront publiées sur cette page au lancement de la plateforme. Nous ne publions aucune coordonnée fictive en attendant."],
      ["Membres", "Si tu as déjà un compte approuvé, passe par ton espace utilisateur pour tes inventions, tes demandes et tes discussions."],
      ["Pas de formulaire pour le moment", "Il n'y a pas encore de formulaire de contact : nous préférons ne pas simuler un envoi qui n'aboutirait nulle part. Un canal de contact réel sera ouvert au lancement."],
    ]},
  },
  en: {
    terms: { title: "Terms of use", sections: [
      ["1. Purpose", "InventAfrik is a pan-African platform connecting inventors, investors and partners around African inventions. The platform is in development: some features may change, be limited or temporarily unavailable."],
      ["2. Accounts", "Every account (inventor, investor or partner) is manually approved by the administration before the first sign-in. By creating an account you agree to provide accurate information and to respect the rights of third parties. The administration may reject a request, suspend or close an account in case of breach."],
      ["3. Inventions and publication", "Every invention is moderated before publication. Once published, the title, summary, full description and public photos are visible to everyone, without signing in. Inventors remain solely responsible for the content they publish. Publishing on InventAfrik does not, by itself, constitute legal protection for the invention: it is up to the inventor to protect their rights before any disclosure."],
      ["4. Private documents", "Private documents attached to an invention stay hidden from the public. The administration can read them for moderation. Do not upload a document you do not want the administration to see."],
      ["5. Matching", "Favorites are private. When an investor or partner expresses interest, the inventor sees their name, role and country; no contact details are shared before the inventor accepts. Messaging only opens after acceptance, between the two parties. The administration has no access to message content. Exchanges and proposals between members do not bind InventAfrik, which is not a party to any contract between members."],
      ["6. Payment", "No online payment is currently offered on the platform. If you are asked for payment in InventAfrik's name outside the platform, treat it as suspicious."],
      ["7. Moderation", "InventAfrik reserves the right to moderate, reject or remove any content and to suspend any account in case of breach of these terms."],
      ["8. Changes to these terms", "These terms may evolve with the platform. The version published on this page is the one that applies."],
    ]},
    privacy: { title: "Privacy policy", sections: [
      ["1. Data collected", "InventAfrik only collects the data needed to operate the platform: account and profile information, inventions and uploaded files, favorites, expressions of interest, messages, notifications, and technical and audit logs of sensitive actions."],
      ["2. What is public, what is not", "After moderation and publication, an invention (title, summary, full description, public photos) is visible to everyone. Favorites are private. Before an expression of interest is accepted, no contact details (email, phone, city, organisation) are exposed to the other party. Private documents are hidden from the public but readable by the administration for moderation."],
      ["3. Messages", "Messages are visible to the two parties of the conversation. The administration has no access to their content. They are not end-to-end encrypted: do not share sensitive information you do not want stored on the platform."],
      ["4. Passwords and cookies", "Passwords are stored hashed, never in plain text. The session cookie is strictly necessary to sign in; the language preference is stored in your browser. No advertising cookies are used."],
      ["5. Sharing", "InventAfrik does not sell your data. It is hosted with the platform's hosting provider and only shared with other members in the cases described above (published invention, accepted interest)."],
      ["6. Your rights", "You can request access, correction or deletion of your data. Public contact details will be published on the Contact page at launch; meanwhile, members can go through their user space."],
    ]},
    notice: { title: "Legal notice", sections: [
      ["Publisher", "Platform in development. The full identity of the publishing entity (name, legal form, registration, address, publication director) will be published here before going to production."],
      ["Hosting", "The platform is hosted on Cloudflare infrastructure. The host's full details will be published here before going to production."],
      ["Intellectual property", "Inventions, texts, photos and documents published by members remain their authors' property. The InventAfrik name and logo may not be reused without permission."],
      ["Access", "Member features are reserved for accounts manually approved by the administration."],
    ]},
    contact: { title: "Contact", sections: [
      ["Public contact details", "InventAfrik's public contact details (email, phone, address) will be published on this page at the platform launch. We publish no fictitious details meanwhile."],
      ["Members", "If you already have an approved account, use your user space for your inventions, requests and conversations."],
      ["No form for now", "There is no contact form yet: we prefer not to simulate a send that would go nowhere. A real contact channel will open at launch."],
    ]},
  },
};

function pageHtml(nonce) {
  const strings = JSON.stringify(STRINGS).replace(/</g, "\\u003c");
  const countries = JSON.stringify(COUNTRIES);
  const legalPages = JSON.stringify(LEGAL_PAGES).replace(/</g, "\\u003c");
  const publicContact = JSON.stringify(PUBLIC_CONTACT).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>InventAfrik</title>
<style nonce="${nonce}">
:root{--ink:#14213d;--gold:#b8860b;--green:#128a43;--green2:#35c759;--bg:#f6f7f4;--card:#fff;--muted:#5b6577;--line:#e1e6dc;--ok:#157347;--bad:#b02a37;--navy:#0b2a5b;--navy2:#071c3d}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--ink)}
header{background:var(--navy);color:#fff;padding:12px 16px;display:flex;align-items:center;gap:8px;position:sticky;top:0;z-index:5;flex-wrap:wrap}
header .brand{font-weight:800;font-size:20px;cursor:pointer;line-height:1.05;display:flex;align-items:center}header .brand span{color:var(--green2)}header .brand small{display:block;font-size:10px;font-weight:600;color:#cfe0f5;font-style:italic}header .brand img{height:46px;width:auto;max-width:170px;object-fit:contain;background:#fff;border-radius:9px;padding:3px 7px;display:block}
header .spacer{flex:1}
button{font:inherit;border:0;border-radius:10px;padding:12px 16px;min-height:48px;cursor:pointer;background:#e9e4d8;color:var(--ink);font-weight:600}
button.primary{background:var(--green);color:#fff}button.secondary{background:#fff;color:var(--navy)}button.outline-light{background:transparent;color:#fff;border:1px solid #ffffff88}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #8fd6a8;outline-offset:2px}button.ok{background:var(--ok);color:#fff}button.bad{background:var(--bad);color:#fff}
button.ghost{background:transparent;color:#fff;border:1px solid #ffffff66;min-height:40px;padding:8px 12px}
button:disabled{opacity:.5}
main{max-width:1120px;margin:0 auto;padding:16px}#view.narrow{max-width:680px;margin:0 auto}
.hero{background:linear-gradient(135deg,var(--navy2),var(--navy) 55%,#0d5c33);color:#fff;border-radius:22px;padding:38px 28px;margin:0 0 16px;box-shadow:0 14px 34px #0b2a5b26}
.hero h1{font-size:clamp(30px,5vw,52px);line-height:1.08;margin:12px 0;max-width:780px}.hero p{margin:0;color:#e2ebf8;font-size:18px;line-height:1.55;max-width:720px}.hero-badge{display:inline-block;background:#ffffff1f;border:1px solid #ffffff55;border-radius:999px;padding:6px 12px;font-weight:700;font-size:13px}.hero-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px}.hero-actions button{flex:1;min-width:190px}.trust{display:flex;gap:8px;flex-wrap:wrap;margin-top:20px}.trust span{background:#0000002b;border-radius:999px;padding:7px 11px;font-size:13px;font-weight:600}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:0 0 12px}
label{display:block;font-weight:600;margin:14px 0 6px}
input,textarea,select{width:100%;padding:13px;border:1px solid #c9c2b2;border-radius:10px;font-size:16px;font:inherit;background:#fff}
input[type=checkbox]{width:auto;transform:scale(1.3);margin-right:10px}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}.chips button{min-height:44px;padding:9px 14px;border-radius:999px}
.chips button[aria-selected="true"]{background:var(--gold);color:#fff}
.name{font-weight:700;font-size:17px;overflow-wrap:anywhere}.meta{color:var(--muted);font-size:14px;margin-top:3px;overflow-wrap:anywhere}
.badge{display:inline-block;background:#efe7d2;color:#6b5200;border-radius:999px;padding:2px 10px;font-size:13px;font-weight:700;margin:6px 6px 0 0}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.actions button{flex:1;min-width:130px}
.msg{border-radius:10px;padding:12px 14px;margin:0 0 12px;font-weight:600}
.msg.err{background:#fbe9eb;color:var(--bad)}.msg.ok{background:#e6f4ec;color:var(--ok)}.msg.info{background:#fdf3d7;color:#6b5200}
.empty{color:var(--muted);text-align:center;padding:28px 8px}
h2{font-size:19px;margin:6px 0 8px}h3{font-size:15px;margin:16px 0 4px;color:var(--muted);text-transform:uppercase;letter-spacing:.4px}
p.body{white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0}
img.photo{width:100%;height:auto;max-height:520px;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:10px;margin-top:8px;display:block}
.inv-cover{width:100%;height:180px;object-fit:cover;border-radius:10px;margin:0 0 10px;display:block;background:#efe7d2}
a.doc{display:block;margin-top:8px;color:var(--gold);font-weight:700;overflow-wrap:anywhere}
.warn{background:#fdf3d7;border:1px solid #e8c15a;border-radius:12px;padding:14px;margin-top:16px}
.warn p{margin:6px 0}.ack{display:flex;align-items:flex-start;gap:4px;font-weight:600;margin-top:12px}
.searchrow{display:flex;gap:8px;flex-wrap:wrap}.searchrow input{flex:2;min-width:170px}.searchrow select{flex:1;min-width:150px}
.section{margin:30px 0}.section-head{margin:0 0 14px}.section-head h2{font-size:28px;margin:0 0 6px}.section-head p{color:var(--muted);margin:0;font-size:16px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 8px}.stat{background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px;text-align:center}.stat b{display:block;font-size:30px;color:var(--navy)}.stat span{color:var(--muted);font-size:13px;font-weight:600}
.grid-domains{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}.domain-card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px 14px;text-align:left;min-height:104px}.domain-card:hover{border-color:var(--green)}.domain-icon{display:block;font-size:28px;margin-bottom:8px}.domain-name{font-weight:800;color:var(--navy);line-height:1.25}
.grid-3{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}.role-card,.step-card{margin:0}.role-icon{font-size:34px;margin-bottom:10px}.step-num{width:38px;height:38px;border-radius:50%;background:var(--green);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;margin-bottom:12px}
.grid-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-top:14px}.inv-card{margin:0;display:flex;flex-direction:column}.inv-card .actions{margin-top:auto;padding-top:14px}
.final{background:linear-gradient(135deg,var(--navy),#0d5c33);color:#fff;border-radius:22px;padding:34px 26px;margin:34px 0 16px;text-align:center}.final h2{font-size:32px;margin:0 0 10px}.final p{color:#e2ebf8;max-width:680px;margin:0 auto}.final .hero-actions{justify-content:center;max-width:620px;margin-left:auto;margin-right:auto}
.footer{text-align:center;}.footer-links{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:12px}.footer-links a{color:var(--navy);font-weight:700;text-decoration:none;padding:10px 8px}.legal h2{font-size:26px}.legal h3{text-transform:none;letter-spacing:0;color:var(--navy);font-size:17px;margin-top:20px}.legal p{line-height:1.65;color:var(--ink)}.ack a{color:var(--navy);font-weight:700}color:var(--muted);padding:22px 10px 34px}.footer b{color:var(--navy)}
@media(max-width:640px){main{padding:12px}.hero{padding:28px 20px}.hero p{font-size:16px}header .brand small{display:none}.stats{gap:7px}.stat{padding:12px 6px}.stat b{font-size:24px}.section-head h2{font-size:24px}}
.hidden{display:none}
</style>
</head>
<body>
<header>
  <div class="brand" id="brand"><img id="brandLogo" class="hidden" alt="InventAfrik"><span id="brandText">Invent<span>Afrik</span><small id="brandSlogan"></small></span></div>
  <div class="spacer"></div>
  <button id="navCatalogue" class="ghost" type="button"></button>
  <button id="navSpace" class="ghost hidden" type="button"></button>
  <button id="navAdmin" class="ghost hidden" type="button"></button>
  <button id="navLogin" class="ghost hidden" type="button"></button>
  <button id="navRegister" class="ghost hidden" type="button"></button>
  <button id="navLogout" class="ghost hidden" type="button"></button>
  <button id="langBtn" class="ghost" type="button">EN</button>
</header>
<main>
  <div id="msg" class="msg hidden" role="status"></div>
  <div id="view"></div>
</main>
<script nonce="${nonce}">
"use strict";
var STR = ${strings};
var LEGAL = ${legalPages};
var PUBLIC_CONTACT = ${publicContact};
var COUNTRIES = ${countries}.split(";").map(function (s) { var p = s.split(":"); return { code: p[0], fr: p[1], en: p[2] }; });
var lang = "fr";
try { lang = localStorage.getItem("inventafrik-lang") === "en" ? "en" : "fr"; } catch (e) {}
var state = {
  me: null, view: "home", regRole: "inventor", domains: [],
  cat: { page: 1, pages: 1, items: [], q: "", domain: "" },
  mine: { status: "all", page: 1, pages: 1, items: [] },
  editing: null, media: [], dirty: false
};
function t(key) { return STR[lang][key] || key; }
function el(tag, cls, text) {
  var node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
function showMsg(text, kind) {
  var box = document.getElementById("msg");
  box.textContent = text || "";
  box.className = "msg " + (kind || "err") + (text ? "" : " hidden");
  if (text) window.scrollTo(0, 0);
}
function errText(data) {
  var code = data && data.error;
  var base = STR[lang].errors[code] || STR[lang].errors.generic;
  if (data && data.fields) {
    var names = Object.keys(data.fields).map(function (f) { return STR[lang].fields[f] || f; });
    if (names.length) base += " : " + names.join(", ") + ".";
  }
  return base;
}
async function api(path, options) {
  var res;
  try {
    res = await fetch(path, Object.assign({ credentials: "same-origin", headers: { "content-type": "application/json" } }, options || {}));
  } catch (e) { throw { error: "network" }; }
  var data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw (data || { error: "generic" });
  return data;
}
async function apiForm(path, formData) {
  var res;
  try {
    res = await fetch(path, { method: "POST", credentials: "same-origin", body: formData });
  } catch (e) { throw { error: "network" }; }
  var data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw (data || { error: "generic" });
  return data;
}
function countryName(code) {
  var found = COUNTRIES.filter(function (c) { return c.code === code; })[0];
  return found ? found[lang] : (code || "");
}
function countrySelect(value, allowEmpty) {
  var sel = document.createElement("select");
  if (allowEmpty) {
    var empty = el("option", "", t("chooseCountry")); empty.value = ""; sel.appendChild(empty);
  }
  COUNTRIES.slice().sort(function (a, b) { return a[lang].localeCompare(b[lang]); }).forEach(function (c) {
    var o = el("option", "", c[lang]); o.value = c.code;
    if (c.code === value) o.selected = true;
    sel.appendChild(o);
  });
  return sel;
}
function field(labelText, input) {
  var wrap = el("div");
  wrap.appendChild(el("label", "", labelText));
  wrap.appendChild(input);
  return wrap;
}
function textInput(value, type, maxLength) {
  var input = document.createElement("input");
  input.type = type || "text";
  if (value) input.value = value;
  if (maxLength) input.maxLength = maxLength;
  return input;
}
function textArea(value, rows, maxLength) {
  var area = document.createElement("textarea");
  area.rows = rows || 4;
  if (value) area.value = value;
  if (maxLength) area.maxLength = maxLength;
  return area;
}
function actionButton(label, cls, run) {
  var b = el("button", cls, label);
  b.type = "button";
  b.onclick = run;
  return b;
}
function confirmButton(label, cls, run) {
  var b = el("button", cls, label);
  b.type = "button";
  function arm() {
    var original = b.textContent;
    b.textContent = t("confirmQ") + " " + original;
    var cancel = el("button", "", t("cancel")); cancel.type = "button";
    b.parentNode.appendChild(cancel);
    b.onclick = function () { b.disabled = true; cancel.remove(); run(); };
    cancel.onclick = function () { cancel.remove(); b.textContent = original; b.onclick = arm; };
  }
  b.onclick = arm;
  return b;
}
function applyStatic() {
  document.documentElement.lang = lang;
  document.title = t("title");
  document.getElementById("langBtn").textContent = lang === "fr" ? "EN" : "FR";
  document.getElementById("brandSlogan").textContent = t("slogan");
  var brandLogo = document.getElementById("brandLogo");
  var brandText = document.getElementById("brandText");
  brandLogo.onload = function () { brandLogo.className = ""; brandText.className = "hidden"; };
  brandLogo.onerror = function () { brandLogo.className = "hidden"; brandText.className = ""; };
  var logoSrc = "/brand/logo-" + lang + ".webp";
  if (brandLogo.getAttribute("src") !== logoSrc) { brandLogo.className = "hidden"; brandText.className = ""; brandLogo.src = logoSrc; }
  document.getElementById("navCatalogue").textContent = t("catalogue");
  document.getElementById("navSpace").textContent = t("mySpace");
  document.getElementById("navAdmin").textContent = t("admin");
  document.getElementById("navLogin").textContent = t("login");
  document.getElementById("navRegister").textContent = t("register");
  document.getElementById("navLogout").textContent = t("logout");
  var logged = Boolean(state.me);
  var isAdmin = logged && (state.me.roles || []).indexOf("admin") !== -1;
  document.getElementById("navSpace").className = "ghost" + (logged ? "" : " hidden");
  document.getElementById("navAdmin").className = "ghost" + (isAdmin ? "" : " hidden");
  document.getElementById("navLogout").className = "ghost" + (logged ? "" : " hidden");
  document.getElementById("navLogin").className = "ghost" + (logged ? " hidden" : "");
  document.getElementById("navRegister").className = "ghost" + (logged ? " hidden" : "");
}
function go(view) {
  state.view = view;
  document.getElementById("view").className = view === "home" ? "" : "narrow";
  showMsg("");
  applyStatic();
  if (view === "home") renderHome();
  else if (view === "register") renderRegister();
  else if (view === "login") renderLogin();
  else if (view === "space") renderSpace();
  else if (view.indexOf("legal:") === 0) renderLegal(view.slice(6));
  window.scrollTo(0, 0);
}
async function loadDomains() {
  if (state.domains.length) return;
  try {
    var data = await api("/api/v1/domains");
    state.domains = data.data || [];
  } catch (e) { state.domains = []; }
}
function domainName(inv) { return lang === "fr" ? inv.domainFr : inv.domainEn; }
function inventionMeta(inv) {
  return [domainName(inv), countryName(inv.countryCode), STR[lang].stages[inv.stage] || inv.stage]
    .filter(Boolean).join(" · ");
}
// ---------- Home / catalogue ----------
function domainIcon(slug) {
  var icons = { agriculture: "🌾", health: "✚", energy: "⚡", ict: "💻", water: "💧", industry: "🏭", environment: "♻️", education: "🎓", fintech: "◈", transport: "🚚", construction: "🏗️" };
  return icons[slug] || "◆";
}
function scrollCatalogue() {
  var s = document.getElementById("catalogueSection");
  if (s) s.scrollIntoView({ behavior: "smooth", block: "start" });
}
function sectionHead(titleKey, textKey) {
  var head = el("div", "section-head");
  head.appendChild(el("h2", "", t(titleKey)));
  if (textKey) head.appendChild(el("p", "", t(textKey)));
  return head;
}
async function renderHome() {
  var view = document.getElementById("view");
  view.className = "";
  view.textContent = "";
  var hero = el("section", "hero");
  hero.appendChild(el("span", "hero-badge", t("heroBadge")));
  hero.appendChild(el("h1", "", t("heroTitle")));
  hero.appendChild(el("p", "", t("heroText")));
  var heroActions = el("div", "hero-actions");
  if (!state.me) {
    heroActions.appendChild(actionButton(t("ctaInventor"), "primary", function () {
      state.regRole = "inventor"; go("register");
    }));
    heroActions.appendChild(actionButton(t("ctaInvestor"), "secondary", function () {
      state.regRole = "investor"; go("register");
    }));
  } else {
    heroActions.appendChild(actionButton(t("mySpace"), "primary", function () { go("space"); }));
  }
  heroActions.appendChild(actionButton(t("ctaCatalogue"), "outline-light", scrollCatalogue));
  hero.appendChild(heroActions);
  var trust = el("div", "trust");
  ["trustApproval", "trustPrivate", "trustModeration"].forEach(function (k) {
    trust.appendChild(el("span", "", "✓ " + t(k)));
  });
  hero.appendChild(trust);
  view.appendChild(hero);

  var stats = el("div", "stats");
  [["statInventionsValue", "—", "statInventions"], ["statDomainsValue", "—", "statDomains"], ["", "3", "statRoles"]]
    .forEach(function (s) {
      var box = el("div", "stat");
      var value = el("b", "", s[1]);
      if (s[0]) value.id = s[0];
      box.appendChild(value);
      box.appendChild(el("span", "", t(s[2])));
      stats.appendChild(box);
    });
  view.appendChild(stats);

  var domainsSection = el("section", "section");
  domainsSection.appendChild(sectionHead("domainsTitle", "domainsText"));
  var domainGrid = el("div", "grid-domains");
  domainGrid.id = "domainGrid";
  domainGrid.appendChild(el("div", "empty", t("loading")));
  domainsSection.appendChild(domainGrid);
  view.appendChild(domainsSection);

  if (!state.me) {
    var rolesSection = el("section", "section");
    rolesSection.appendChild(sectionHead("rolesTitle", ""));
    var rolesGrid = el("div", "grid-3");
    [["inventor", "💡", "roleInventor", "roleInventorText"], ["investor", "📈", "roleInvestor", "roleInvestorText"], ["partner", "🤝", "rolePartner", "rolePartnerText"]]
      .forEach(function (r) {
        var card = el("div", "card role-card");
        card.appendChild(el("div", "role-icon", r[1]));
        card.appendChild(el("div", "name", t(r[2])));
        card.appendChild(el("p", "body", t(r[3])));
        var actions = el("div", "actions");
        actions.appendChild(actionButton(t("join") + " — " + t(r[2]), "primary", function () {
          state.regRole = r[0]; go("register");
        }));
        card.appendChild(actions);
        rolesGrid.appendChild(card);
      });
    rolesSection.appendChild(rolesGrid);
    view.appendChild(rolesSection);
  }

  var howSection = el("section", "section");
  howSection.appendChild(sectionHead("howTitle", ""));
  var howGrid = el("div", "grid-3");
  [["1", "step1Title", "step1Text"], ["2", "step2Title", "step2Text"], ["3", "step3Title", "step3Text"]]
    .forEach(function (s) {
      var card = el("div", "card step-card");
      card.appendChild(el("div", "step-num", s[0]));
      card.appendChild(el("div", "name", t(s[1])));
      card.appendChild(el("p", "body", t(s[2])));
      howGrid.appendChild(card);
    });
  howSection.appendChild(howGrid);
  view.appendChild(howSection);

  var catSection = el("section", "section");
  catSection.id = "catalogueSection";
  catSection.appendChild(sectionHead("catalogueTitle", "catalogueText"));
  var catCard = el("div", "card");
  var row = el("div", "searchrow");
  var q = textInput(state.cat.q, "search", 100);
  q.placeholder = t("searchPh");
  var domainSel = document.createElement("select");
  var all = el("option", "", t("allDomains")); all.value = ""; domainSel.appendChild(all);
  row.appendChild(q); row.appendChild(domainSel);
  catCard.appendChild(row);
  var searchActions = el("div", "actions");
  searchActions.appendChild(actionButton(t("search"), "primary", function () {
    state.cat.q = q.value.trim(); state.cat.domain = domainSel.value; loadCatalogue(true);
  }));
  catCard.appendChild(searchActions);
  catSection.appendChild(catCard);
  var list = el("div", "grid-cards"); list.id = "catList";
  catSection.appendChild(list);
  var moreActions = el("div", "actions");
  var more = actionButton(t("loadMore"), "", function () { state.cat.page += 1; loadCatalogue(false); });
  more.id = "catMore"; more.className = "hidden";
  moreActions.appendChild(more);
  catSection.appendChild(moreActions);
  view.appendChild(catSection);

  if (!state.me) {
    var final = el("section", "final");
    final.appendChild(el("h2", "", t("finalTitle")));
    final.appendChild(el("p", "", t("finalText")));
    var finalActions = el("div", "hero-actions");
    finalActions.appendChild(actionButton(t("ctaInventor"), "primary", function () {
      state.regRole = "inventor"; go("register");
    }));
    finalActions.appendChild(actionButton(t("ctaInvestor"), "secondary", function () {
      state.regRole = "investor"; go("register");
    }));
    final.appendChild(finalActions);
    view.appendChild(final);
  }

  view.appendChild(legalFooter());

  await loadDomains();
  var statDomains = document.getElementById("statDomainsValue");
  if (statDomains) statDomains.textContent = String(state.domains.length);
  domainGrid.textContent = "";
  if (!state.domains.length) domainGrid.appendChild(el("div", "empty", t("emptyCatalogue")));
  state.domains.forEach(function (d) {
    var o = el("option", "", lang === "fr" ? d.nameFr : d.nameEn);
    o.value = d.slug;
    if (d.slug === state.cat.domain) o.selected = true;
    domainSel.appendChild(o);
    var card = document.createElement("button");
    card.type = "button";
    card.className = "domain-card";
    card.appendChild(el("span", "domain-icon", domainIcon(d.slug)));
    card.appendChild(el("span", "domain-name", lang === "fr" ? d.nameFr : d.nameEn));
    card.onclick = function () {
      state.cat.q = ""; q.value = "";
      state.cat.domain = d.slug; domainSel.value = d.slug;
      loadCatalogue(true);
      scrollCatalogue();
    };
    domainGrid.appendChild(card);
  });
  loadCatalogue(true);
}

function renderCatalogue() {
  var list = document.getElementById("catList");
  if (!list) return;
  list.textContent = "";
  if (!state.cat.items.length) list.appendChild(el("div", "empty", t("emptyCatalogue")));
  state.cat.items.forEach(function (inv) {
    var card = el("div", "card inv-card");
    if (inv.coverUrl) {
      var cover = document.createElement("img");
      cover.className = "inv-cover"; cover.alt = inv.title || ""; cover.loading = "lazy";
      cover.onerror = function () { cover.remove(); };
      cover.src = inv.coverUrl;
      card.appendChild(cover);
    }
    if (domainName(inv)) card.appendChild(el("span", "badge", domainName(inv)));
    card.appendChild(el("div", "name", inv.title));
    var meta = [countryName(inv.countryCode), STR[lang].stages[inv.stage] || inv.stage].filter(Boolean).join(" · ");
    if (meta) card.appendChild(el("div", "meta", meta));
    card.appendChild(el("p", "body", inv.summary || ""));
    var actions = el("div", "actions");
    actions.appendChild(actionButton(t("discover"), "primary", function () { openPublicInvention(inv.slug); }));
    card.appendChild(actions);
    list.appendChild(card);
  });
  var more = document.getElementById("catMore");
  if (more) more.className = state.cat.page < state.cat.pages ? "" : "hidden";
}
async function loadCatalogue(reset) {
  if (reset) { state.cat.page = 1; state.cat.items = []; }
  var list = document.getElementById("catList");
  if (reset && list) { list.textContent = ""; list.appendChild(el("div", "empty", t("loading"))); }
  var params = ["page=" + state.cat.page, "limit=12"];
  if (state.cat.q.length >= 2) params.push("q=" + encodeURIComponent(state.cat.q));
  if (state.cat.domain) params.push("domain=" + encodeURIComponent(state.cat.domain));
  try {
    var data = await api("/api/v1/inventions?" + params.join("&"));
    state.cat.items = state.cat.items.concat(data.data || []);
    state.cat.pages = (data.meta && data.meta.pages) || 1;
    if (!state.cat.q && !state.cat.domain) {
      var statInventions = document.getElementById("statInventionsValue");
      if (statInventions) statInventions.textContent = String((data.meta && data.meta.total) || 0);
    }
    renderCatalogue();
  } catch (e) { showMsg(errText(e)); renderCatalogue(); }
}
async function openPublicInvention(slug) {
  showMsg("");
  var view = document.getElementById("view");
  view.className = "narrow";
  view.textContent = "";
  view.appendChild(el("div", "empty", t("loading")));
  try {
    var data = await api("/api/v1/inventions/" + encodeURIComponent(slug));
    var inv = data.data;
    view.textContent = "";
    var card = el("div", "card");
    card.appendChild(el("h2", "", inv.title));
    var meta = inventionMeta(inv);
    if (meta) card.appendChild(el("div", "meta", meta));
    (inv.media || []).forEach(function (m) {
      if (m.mime && m.mime.indexOf("image/") === 0) {
        var img = document.createElement("img");
        img.className = "photo"; img.alt = m.filename || inv.title; img.loading = "lazy";
        img.src = "/api/v1/media/" + encodeURIComponent(m.id) + "/content";
        card.appendChild(img);
      }
    });
    [["summary", inv.summary], ["description", inv.description], ["problem", inv.problem], ["solution", inv.solution]]
      .forEach(function (pair) {
        if (!pair[1]) return;
        card.appendChild(el("h3", "", t(pair[0])));
        card.appendChild(el("p", "body", pair[1]));
      });
    card.appendChild(await connectBox(inv));
    var actions = el("div", "actions");
    actions.appendChild(actionButton(t("back"), "", function () { go("home"); }));
    card.appendChild(actions);
    view.appendChild(card);
    window.scrollTo(0, 0);
  } catch (e) { showMsg(errText(e)); go("home"); }
}

// ---------- Matching (phase 15) ----------
async function connectBox(inv) {
  var box = el("div");
  if (!state.me) {
    box.appendChild(el("p", "body", t("loginToConnect")));
    var a = el("div", "actions");
    a.appendChild(actionButton(t("login"), "primary", function () { go("login"); }));
    box.appendChild(a);
    return box;
  }
  var st = null;
  try { st = (await api("/api/v1/my/connections/state/" + encodeURIComponent(inv.id))).data; } catch (e) { return box; }
  var actions = el("div", "actions");
  var favBtn = actionButton(st.favorite ? t("favRemove") : t("favAdd"), "", async function () {
    try {
      var r = await api("/api/v1/my/favorites/" + encodeURIComponent(inv.id), { method: st.favorite ? "DELETE" : "POST" });
      st.favorite = r.data.favorite;
      favBtn.textContent = st.favorite ? t("favRemove") : t("favAdd");
    } catch (e) { showMsg(errText(e)); }
  });
  actions.appendChild(favBtn);
  box.appendChild(actions);
  if (st.isOwn) { box.appendChild(el("p", "body", t("ownInvention"))); return box; }
  if (st.interest && ["submitted", "viewed", "accepted"].indexOf(st.interest.status) !== -1) {
    box.appendChild(el("span", "badge", t("interestTitle") + " : " + (STR[lang].interestStatus[st.interest.status] || st.interest.status)));
    return box;
  }
  if (!st.canExpressInterest) return box;
  box.appendChild(el("h3", "", t("interestTitle")));
  box.appendChild(el("p", "body", t("interestHint")));
  var msg = textArea("", 3, 1000);
  box.appendChild(field(t("interestMessage"), msg));
  var sendActions = el("div", "actions");
  sendActions.appendChild(actionButton(t("interestSend"), "primary", async function () {
    try {
      await api("/api/v1/my/interests", { method: "POST", body: JSON.stringify({ inventionId: inv.id, message: msg.value.trim() || undefined }) });
      showMsg(t("interestSent"), "ok");
      openPublicInvention(inv.slug);
    } catch (e) { showMsg(errText(e)); }
  }));
  box.appendChild(sendActions);
  return box;
}
function interestBadge(status) {
  return el("span", "badge", STR[lang].interestStatus[status] || status);
}
async function notificationsCard() {
  var card = el("div", "card");
  try {
    var data = await api("/api/v1/my/notifications");
    var unread = (data.meta && data.meta.unread) || 0;
    card.appendChild(el("h2", "", t("notifications") + (unread ? " (" + unread + " " + t("unread") + ")" : "")));
    if (!data.data.length) card.appendChild(el("div", "empty", t("emptyNotifications")));
    data.data.forEach(function (n) {
      var line = el("p", "body", (n.actorName || "") + " " + (STR[lang].notifText[n.type] || n.type) + " " + (n.inventionTitle || "") + (n.readAt ? "" : " •"));
      card.appendChild(line);
    });
    if (unread) {
      var a = el("div", "actions");
      a.appendChild(actionButton(t("markAllRead"), "", async function () {
        try { await api("/api/v1/my/notifications/read-all", { method: "POST" }); go("space"); }
        catch (e) { showMsg(errText(e)); }
      }));
      card.appendChild(a);
    }
  } catch (e) { card.appendChild(el("h2", "", t("notifications"))); }
  return card;
}
async function favoritesCard() {
  var card = el("div", "card");
  card.appendChild(el("h2", "", t("myFavorites")));
  try {
    var data = await api("/api/v1/my/favorites");
    if (!data.data.length) card.appendChild(el("div", "empty", t("emptyFavorites")));
    data.data.forEach(function (inv) {
      var row = el("div", "card");
      row.appendChild(el("div", "name", inv.title));
      var a = el("div", "actions");
      a.appendChild(actionButton(t("discover"), "primary", function () { openPublicInvention(inv.slug); }));
      a.appendChild(actionButton(t("favRemove"), "", async function () {
        try { await api("/api/v1/my/favorites/" + encodeURIComponent(inv.id), { method: "DELETE" }); go("space"); }
        catch (e) { showMsg(errText(e)); }
      }));
      row.appendChild(a);
      card.appendChild(row);
    });
  } catch (e) { showMsg(errText(e)); }
  return card;
}
async function interestsCard(received) {
  var card = el("div", "card");
  card.appendChild(el("h2", "", t(received ? "interestsReceived" : "myInterestsSent")));
  try {
    var data = await api(received ? "/api/v1/my/interests/received" : "/api/v1/my/interests");
    if (!data.data.length) card.appendChild(el("div", "empty", t(received ? "emptyInterestsReceived" : "emptyInterestsSent")));
    data.data.forEach(function (it) {
      var row = el("div", "card");
      row.appendChild(el("div", "name", it.inventionTitle));
      var who = received
        ? [it.senderName, (it.senderRoles || "").split(",").map(function (r) { return STR[lang].roles[r] || r; }).join(" / "), countryName(it.senderCountry)].filter(Boolean).join(" · ")
        : [it.inventorName, countryName(it.inventorCountry)].filter(Boolean).join(" · ");
      if (who) row.appendChild(el("div", "meta", who));
      row.appendChild(interestBadge(it.status));
      if (it.message) row.appendChild(el("p", "body", it.message));
      var a = el("div", "actions");
      if (received && ["submitted", "viewed"].indexOf(it.status) !== -1) {
        a.appendChild(actionButton(t("accept"), "primary", async function () {
          try { var r = await api("/api/v1/my/interests/" + encodeURIComponent(it.id) + "/accept", { method: "POST" }); openConversation(r.data.conversationId); }
          catch (e) { showMsg(errText(e)); }
        }));
        a.appendChild(confirmButton(t("decline"), "", async function () {
          try { await api("/api/v1/my/interests/" + encodeURIComponent(it.id) + "/decline", { method: "POST" }); go("space"); }
          catch (e) { showMsg(errText(e)); }
        }));
      }
      if (!received && ["submitted", "viewed"].indexOf(it.status) !== -1) {
        a.appendChild(confirmButton(t("withdraw"), "", async function () {
          try { await api("/api/v1/my/interests/" + encodeURIComponent(it.id) + "/withdraw", { method: "POST" }); go("space"); }
          catch (e) { showMsg(errText(e)); }
        }));
      }
      if (it.conversationId) {
        a.appendChild(actionButton(t("openConversation"), "primary", function () { openConversation(it.conversationId); }));
      }
      row.appendChild(a);
      card.appendChild(row);
    });
  } catch (e) { showMsg(errText(e)); }
  return card;
}
async function conversationsCard() {
  var card = el("div", "card");
  card.appendChild(el("h2", "", t("myConversations")));
  try {
    var data = await api("/api/v1/my/conversations");
    if (!data.data.length) card.appendChild(el("div", "empty", t("emptyConversations")));
    data.data.forEach(function (c) {
      var row = el("div", "card");
      row.appendChild(el("div", "name", c.otherName + " — " + c.inventionTitle));
      if (c.unreadCount) row.appendChild(el("span", "badge", c.unreadCount + " " + t("unread")));
      if (c.lastMessage) row.appendChild(el("p", "body", c.lastMessage));
      var a = el("div", "actions");
      a.appendChild(actionButton(t("openConversation"), "primary", function () { openConversation(c.id); }));
      row.appendChild(a);
      card.appendChild(row);
    });
  } catch (e) { showMsg(errText(e)); }
  return card;
}
async function openConversation(id) {
  showMsg("");
  var view = document.getElementById("view");
  view.className = "narrow";
  view.textContent = "";
  view.appendChild(el("div", "empty", t("loading")));
  try {
    var data = await api("/api/v1/my/conversations/" + encodeURIComponent(id) + "/messages");
    var conv = data.data.conversation;
    view.textContent = "";
    var card = el("div", "card");
    card.appendChild(el("h2", "", conv.otherName + " — " + conv.inventionTitle));
    data.data.messages.forEach(function (m) {
      var mine = state.me && m.senderId === state.me.id;
      card.appendChild(el("div", "meta", mine ? t("you") : m.senderName));
      card.appendChild(el("p", "body", m.body));
    });
    if (conv.blocked) {
      card.appendChild(el("p", "body", t("blockedNote")));
    } else {
      var input = textArea("", 3, 2000);
      input.placeholder = t("messagePh");
      card.appendChild(field(t("send"), input));
      var a = el("div", "actions");
      a.appendChild(actionButton(t("send"), "primary", async function () {
        try {
          await api("/api/v1/my/conversations/" + encodeURIComponent(id) + "/messages", { method: "POST", body: JSON.stringify({ body: input.value.trim() }) });
          openConversation(id);
        } catch (e) { showMsg(errText(e)); }
      }));
      a.appendChild(confirmButton(t("block"), "", async function () {
        try { await api("/api/v1/my/conversations/" + encodeURIComponent(id) + "/block", { method: "POST" }); openConversation(id); }
        catch (e) { showMsg(errText(e)); }
      }));
      card.appendChild(a);
    }
    var back = el("div", "actions");
    back.appendChild(actionButton(t("backToSpace"), "", function () { go("space"); }));
    card.appendChild(back);
    view.appendChild(card);
    window.scrollTo(0, 0);
  } catch (e) { showMsg(errText(e)); go("space"); }
}
// ---------- Legal / contact ----------
var LEGAL_PATHS = { terms: "/conditions", privacy: "/confidentialite", notice: "/mentions-legales", contact: "/contact" };
function legalFooter() {
  var footer = el("footer", "footer");
  var brand = el("div", ""); brand.appendChild(el("b", "", "InventAfrik")); footer.appendChild(brand);
  footer.appendChild(el("div", "", t("footerText")));
  footer.appendChild(el("div", "meta", t("footerNote")));
  var links = el("nav", "footer-links");
  [["terms", "legalTerms"], ["privacy", "legalPrivacy"], ["notice", "legalNotice"], ["contact", "contact"]].forEach(function (pair) {
    var a = document.createElement("a");
    a.href = LEGAL_PATHS[pair[0]]; a.textContent = t(pair[1]);
    a.onclick = function (e) { e.preventDefault(); go("legal:" + pair[0]); };
    links.appendChild(a);
  });
  footer.appendChild(links);
  return footer;
}
function renderLegal(page) {
  var view = document.getElementById("view");
  view.textContent = "";
  var data = (LEGAL[lang] || LEGAL.fr)[page] || LEGAL[lang].terms;
  var card = el("div", "card legal");
  card.appendChild(el("h2", "", data.title));
  card.appendChild(el("div", "msg info", t("legalDraftNote")));
  data.sections.forEach(function (sec) {
    card.appendChild(el("h3", "", sec[0]));
    card.appendChild(el("p", "", sec[1]));
  });
  if (page === "contact") {
    var shown = [PUBLIC_CONTACT.entity, PUBLIC_CONTACT.email, PUBLIC_CONTACT.phone, PUBLIC_CONTACT.address].filter(Boolean);
    shown.forEach(function (line) { card.appendChild(el("p", "", line)); });
  }
  var actions = el("div", "actions");
  actions.appendChild(actionButton(t("back"), "", function () { go("home"); }));
  card.appendChild(actions);
  view.appendChild(card);
  view.appendChild(legalFooter());
}
// ---------- Register / login ----------
function renderRegister() {
  var view = document.getElementById("view");
  view.textContent = "";
  var card = el("div", "card");
  card.appendChild(el("h2", "", t("registerTitle")));
  var note = el("div", "msg info", t("registerNote"));
  card.appendChild(note);
  var roleSel = document.createElement("select");
  [["inventor", "roleInventor"], ["investor", "roleInvestor"], ["partner", "rolePartner"]].forEach(function (r) {
    var o = el("option", "", t(r[1])); o.value = r[0];
    if (r[0] === state.regRole) o.selected = true;
    roleSel.appendChild(o);
  });
  card.appendChild(field(t("role"), roleSel));
  var name = textInput("", "text", 120); name.autocomplete = "name";
  card.appendChild(field(t("name"), name));
  var email = textInput("", "email", 254); email.autocomplete = "email"; email.inputMode = "email";
  card.appendChild(field(t("email"), email));
  var country = countrySelect("", true);
  card.appendChild(field(t("country"), country));
  var city = textInput("", "text", 100);
  card.appendChild(field(t("city"), city));
  var organization = textInput("", "text", 160);
  card.appendChild(field(t("organization"), organization));
  var extra = textInput("", "text", 120);
  var extraWrap = field(t("professionalTitle"), extra);
  card.appendChild(extraWrap);
  function syncExtra() {
    var label = roleSel.value === "inventor" ? t("professionalTitle")
      : roleSel.value === "investor" ? t("investorType") : t("partnerType");
    extraWrap.firstChild.textContent = label;
  }
  roleSel.onchange = syncExtra; syncExtra();
  var password = textInput("", "password", 200); password.autocomplete = "new-password";
  card.appendChild(field(t("password") + " — " + t("passwordHint"), password));
  var confirm = textInput("", "password", 200); confirm.autocomplete = "new-password";
  card.appendChild(field(t("passwordConfirm"), confirm));
  var accept = document.createElement("input");
  accept.type = "checkbox"; accept.id = "acceptTerms";
  var ack = el("label", "ack");
  ack.appendChild(accept);
  var ackText = el("span", "", t("acceptTermsA"));
  var termsLink = document.createElement("a");
  termsLink.href = "/conditions"; termsLink.target = "_blank"; termsLink.rel = "noopener";
  termsLink.textContent = t("legalTerms");
  var privacyLink = document.createElement("a");
  privacyLink.href = "/confidentialite"; privacyLink.target = "_blank"; privacyLink.rel = "noopener";
  privacyLink.textContent = t("legalPrivacy");
  ackText.appendChild(termsLink);
  ackText.appendChild(document.createTextNode(t("acceptTermsB")));
  ackText.appendChild(privacyLink);
  ackText.appendChild(document.createTextNode("."));
  ack.appendChild(ackText);
  card.appendChild(ack);
  var actions = el("div", "actions");
  var submit = actionButton(t("createAccount"), "primary", async function () {
    showMsg("");
    if (!accept.checked) { showMsg(t("acceptRequired")); return; }
    if (password.value !== confirm.value) { showMsg(STR[lang].errors.password_mismatch); return; }
    submit.disabled = true;
    var body = {
      role: roleSel.value, name: name.value.trim(), email: email.value.trim(),
      password: password.value, countryCode: country.value || undefined,
      city: city.value.trim() || undefined, organization: organization.value.trim() || undefined,
      locale: lang
    };
    if (roleSel.value === "inventor") body.professionalTitle = extra.value.trim() || undefined;
    if (roleSel.value === "investor") body.investorType = extra.value.trim() || undefined;
    if (roleSel.value === "partner") body.partnerType = extra.value.trim() || undefined;
    try {
      await api("/api/v1/auth/register", { method: "POST", body: JSON.stringify(body) });
      password.value = ""; confirm.value = "";
      go("login");
      showMsg(t("registeredOk"), "ok");
    } catch (e) { showMsg(errText(e)); }
    submit.disabled = false;
  });
  actions.appendChild(submit);
  card.appendChild(actions);
  var alt = el("div", "actions");
  alt.appendChild(actionButton(t("haveAccount"), "", function () { go("login"); }));
  card.appendChild(alt);
  view.appendChild(card);
}
function renderLogin() {
  var view = document.getElementById("view");
  view.textContent = "";
  var card = el("div", "card");
  card.appendChild(el("h2", "", t("loginTitle")));
  var email = textInput("", "email", 254); email.autocomplete = "email"; email.inputMode = "email";
  card.appendChild(field(t("email"), email));
  var password = textInput("", "password", 200); password.autocomplete = "current-password";
  card.appendChild(field(t("password"), password));
  var actions = el("div", "actions");
  var submit = actionButton(t("login"), "primary", async function () {
    showMsg("");
    submit.disabled = true;
    try {
      await api("/api/v1/auth/login", { method: "POST", body: JSON.stringify({
        email: email.value.trim(), password: password.value
      }) });
      password.value = "";
      await checkSession();
      if (state.me) go("space");
    } catch (e) {
      if (e && e.error === "account_pending_or_suspended") {
        var msg = e.status === "pending" ? t("pendingMsg")
          : e.status === "suspended" ? t("suspendedMsg")
          : e.status === "rejected" ? t("rejectedMsg") : t("closedMsg");
        showMsg(msg, "info");
      } else showMsg(errText(e));
    }
    submit.disabled = false;
  });
  actions.appendChild(submit);
  card.appendChild(actions);
  password.addEventListener("keydown", function (e) { if (e.key === "Enter") submit.click(); });
  var alt = el("div", "actions");
  alt.appendChild(actionButton(t("noAccount"), "", function () { go("register"); }));
  card.appendChild(alt);
  view.appendChild(card);
}
// ---------- Space ----------
function isInventor() {
  var roles = (state.me && state.me.roles) || [];
  return roles.indexOf("inventor") !== -1 || roles.indexOf("admin") !== -1;
}
async function renderSpace() {
  if (!state.me) { go("login"); return; }
  var view = document.getElementById("view");
  view.textContent = "";
  var hello = el("div", "card");
  hello.appendChild(el("h2", "", t("hello") + " " + (state.me.name || "") + " — " + (STR[lang].roles[state.me.role] || state.me.role)));
  view.appendChild(hello);
  if (isInventor()) {
    var mineCard = el("div", "card");
    mineCard.appendChild(el("h2", "", t("myInventions")));
    var chips = el("div", "chips"); chips.id = "mineChips";
    mineCard.appendChild(chips);
    var list = el("div"); list.id = "mineList";
    mineCard.appendChild(list);
    var actions = el("div", "actions");
    actions.appendChild(actionButton(t("newInvention"), "primary", function () { openEditor(null); }));
    var more = actionButton(t("loadMore"), "", function () { state.mine.page += 1; loadMine(false); });
    more.id = "mineMore"; more.className = "hidden";
    actions.appendChild(more);
    mineCard.appendChild(actions);
    view.appendChild(mineCard);
    renderMineChips();
    loadMine(true);
  }
  view.appendChild(await notificationsCard());
  if (isInventor()) view.appendChild(await interestsCard(true));
  var roles = (state.me && state.me.roles) || [];
  if (roles.indexOf("investor") !== -1 || roles.indexOf("partner") !== -1) {
    view.appendChild(await interestsCard(false));
  }
  view.appendChild(await conversationsCard());
  view.appendChild(await favoritesCard());
  view.appendChild(await profileCard());
}
function renderMineChips() {
  var wrap = document.getElementById("mineChips");
  if (!wrap) return;
  wrap.textContent = "";
  ["all", "draft", "pending_review", "published", "rejected"].forEach(function (status) {
    var b = el("button", "", STR[lang].statuses[status]);
    b.type = "button";
    b.setAttribute("aria-selected", state.mine.status === status ? "true" : "false");
    b.onclick = function () { state.mine.status = status; renderMineChips(); loadMine(true); };
    wrap.appendChild(b);
  });
}
function renderMine() {
  var list = document.getElementById("mineList");
  if (!list) return;
  list.textContent = "";
  if (!state.mine.items.length) list.appendChild(el("div", "empty", t("emptyMine")));
  state.mine.items.forEach(function (inv) {
    var card = el("div", "card");
    card.appendChild(el("div", "name", inv.title));
    var meta = inventionMeta(inv);
    if (meta) card.appendChild(el("div", "meta", meta));
    card.appendChild(el("span", "badge", STR[lang].statusOne[inv.status] || inv.status));
    if (inv.status === "rejected" && inv.moderationNote) {
      card.appendChild(el("h3", "", t("rejectionReason")));
      card.appendChild(el("p", "body", inv.moderationNote));
    }
    var actions = el("div", "actions");
    actions.appendChild(actionButton(t("edit"), "primary", function () { openEditor(inv); }));
    card.appendChild(actions);
    list.appendChild(card);
  });
  var more = document.getElementById("mineMore");
  if (more) more.className = state.mine.page < state.mine.pages ? "" : "hidden";
}
async function loadMine(reset) {
  if (reset) { state.mine.page = 1; state.mine.items = []; }
  var list = document.getElementById("mineList");
  if (reset && list) { list.textContent = ""; list.appendChild(el("div", "empty", t("loading"))); }
  try {
    var data = await api("/api/v1/my/inventions?status=" + state.mine.status + "&page=" + state.mine.page + "&limit=25");
    state.mine.items = state.mine.items.concat(data.data || []);
    state.mine.pages = (data.meta && data.meta.pages) || 1;
    renderMine();
  } catch (e) {
    if (e && e.error === "unauthorized") { state.me = null; go("login"); showMsg(errText(e)); return; }
    showMsg(errText(e)); renderMine();
  }
}
async function profileCard() {
  var card = el("div", "card");
  card.appendChild(el("h2", "", t("profile")));
  var name = textInput(state.me.name || "", "text", 120);
  card.appendChild(field(t("name"), name));
  var country = countrySelect("", true);
  card.appendChild(field(t("country"), country));
  var city = textInput("", "text", 100);
  card.appendChild(field(t("city"), city));
  var organization = textInput("", "text", 160);
  card.appendChild(field(t("organization"), organization));
  var biography = textArea("", 3, 2000);
  card.appendChild(field(t("biography"), biography));
  try {
    var data = await api("/api/v1/profile");
    var p = data.data || {};
    if (p.name) name.value = p.name;
    if (p.countryCode) country.value = p.countryCode;
    if (p.city) city.value = p.city;
    if (p.organization) organization.value = p.organization;
    if (p.biography) biography.value = p.biography;
    card.dataset.website = p.website || "";
    card.dataset.professionalTitle = p.professionalTitle || "";
  } catch (e) { /* profile stays editable with session data */ }
  var actions = el("div", "actions");
  actions.appendChild(actionButton(t("saveProfile"), "primary", async function () {
    showMsg("");
    try {
      await api("/api/v1/profile", { method: "PATCH", body: JSON.stringify({
        name: name.value.trim(), countryCode: country.value || undefined,
        city: city.value.trim() || undefined, organization: organization.value.trim() || undefined,
        biography: biography.value.trim() || undefined, locale: lang,
        website: card.dataset.website || undefined,
        professionalTitle: card.dataset.professionalTitle || undefined
      }) });
      if (state.me) state.me.name = name.value.trim();
      showMsg(t("done"), "ok");
    } catch (e) { showMsg(errText(e)); }
  }));
  card.appendChild(actions);
  return card;
}
// ---------- Invention editor ----------
async function openEditor(inv) {
  showMsg("");
  await loadDomains();
  state.editing = inv;
  state.media = [];
  state.dirty = false;
  var locked = inv && (inv.status === "pending_review" || inv.status === "published");
  var view = document.getElementById("view");
  view.textContent = "";
  var card = el("div", "card");
  card.appendChild(el("h2", "", inv ? t("editorEdit") : t("editorNew")));
  if (inv) card.appendChild(el("span", "badge", STR[lang].statusOne[inv.status] || inv.status));
  if (inv && inv.status === "rejected" && inv.moderationNote) {
    card.appendChild(el("h3", "", t("rejectionReason")));
    card.appendChild(el("p", "body", inv.moderationNote));
  }
  if (locked) {
    card.appendChild(el("div", "msg info", inv.status === "pending_review" ? t("lockedPending") : t("lockedPublished")));
  }
  var title = textInput(inv ? inv.title : "", "text", 160);
  card.appendChild(field(t("fTitle"), title));
  var summary = textArea(inv ? inv.summary : "", 3, 600);
  card.appendChild(field(t("fSummary"), summary));
  var description = textArea(inv ? inv.description : "", 7, 10000);
  card.appendChild(field(t("fDescription"), description));
  var problem = textArea(inv ? inv.problem : "", 3, 5000);
  card.appendChild(field(t("fProblem"), problem));
  var solution = textArea(inv ? inv.solution : "", 3, 5000);
  card.appendChild(field(t("fSolution"), solution));
  var domainSel = document.createElement("select");
  var noDomain = el("option", "", t("chooseDomain")); noDomain.value = ""; domainSel.appendChild(noDomain);
  state.domains.forEach(function (d) {
    var o = el("option", "", lang === "fr" ? d.nameFr : d.nameEn);
    o.value = d.id;
    if (inv && inv.domainId === d.id) o.selected = true;
    domainSel.appendChild(o);
  });
  card.appendChild(field(t("fDomain"), domainSel));
  var country = countrySelect(inv ? inv.countryCode : "", true);
  card.appendChild(field(t("country"), country));
  var stageSel = document.createElement("select");
  var noStage = el("option", "", t("chooseStage")); noStage.value = ""; stageSel.appendChild(noStage);
  Object.keys(STR[lang].stages).forEach(function (stage) {
    var o = el("option", "", STR[lang].stages[stage]);
    o.value = stage;
    if (inv && inv.stage === stage) o.selected = true;
    stageSel.appendChild(o);
  });
  card.appendChild(field(t("fStage"), stageSel));
  var inputs = [title, summary, description, problem, solution, domainSel, country, stageSel];
  inputs.forEach(function (input) {
    input.disabled = Boolean(locked);
    input.addEventListener("input", function () { state.dirty = true; });
    input.addEventListener("change", function () { state.dirty = true; });
  });
  function payload() {
    return {
      title: title.value.trim(), summary: summary.value.trim(), description: description.value.trim(),
      problem: problem.value.trim() || undefined, solution: solution.value.trim() || undefined,
      domainId: domainSel.value || undefined, countryCode: country.value || undefined,
      stage: stageSel.value || undefined
    };
  }
  var actions = el("div", "actions");
  if (!locked) {
    actions.appendChild(actionButton(t("saveDraft"), "primary", async function () {
      showMsg("");
      try {
        var data = inv
          ? await api("/api/v1/my/inventions/" + encodeURIComponent(inv.id), { method: "PATCH", body: JSON.stringify(payload()) })
          : await api("/api/v1/my/inventions", { method: "POST", body: JSON.stringify(payload()) });
        showMsg(t("saved"), "ok");
        openEditor(data.data);
      } catch (e) { showMsg(errText(e)); }
    }));
    if (inv) {
      actions.appendChild(confirmButton(t("deleteInvention"), "bad", async function () {
        try {
          await api("/api/v1/my/inventions/" + encodeURIComponent(inv.id), { method: "DELETE" });
          showMsg(t("done"), "ok");
          go("space");
        } catch (e) { showMsg(errText(e)); }
      }));
    }
  }
  actions.appendChild(actionButton(t("myInventions"), "", function () { go("space"); }));
  card.appendChild(actions);
  // Media
  card.appendChild(el("h3", "", t("media")));
  card.appendChild(el("div", "meta", t("mediaHint")));
  var mediaBox = el("div");
  card.appendChild(mediaBox);
  if (!inv) {
    mediaBox.appendChild(el("div", "meta", t("mediaSaveFirst")));
  } else {
    renderMedia(mediaBox, inv, locked);
    loadMedia(mediaBox, inv, locked);
    if (!locked) {
      var accessSel = document.createElement("select");
      var pub = el("option", "", t("publicPhoto")); pub.value = "public"; accessSel.appendChild(pub);
      var priv = el("option", "", t("privateDoc")); priv.value = "private"; accessSel.appendChild(priv);
      card.appendChild(field(t("media"), accessSel));
      var file = document.createElement("input");
      file.type = "file";
      file.accept = "image/jpeg,image/png,image/webp,application/pdf";
      card.appendChild(field(t("addFile"), file));
      var uploadActions = el("div", "actions");
      uploadActions.appendChild(actionButton(t("addFile"), "primary", async function () {
        showMsg("");
        if (!file.files || !file.files.length) { showMsg(STR[lang].errors.file_required); return; }
        var form = new FormData();
        form.append("file", file.files[0]);
        form.append("access", accessSel.value);
        try {
          await apiForm("/api/v1/my/inventions/" + encodeURIComponent(inv.id) + "/media", form);
          file.value = "";
          showMsg(t("done"), "ok");
          loadMedia(mediaBox, inv, locked);
        } catch (e) { showMsg(errText(e)); }
      }));
      card.appendChild(uploadActions);
    }
  }
  // Submit with mandatory warnings
  if (inv && !locked) {
    var warn = el("div", "warn");
    warn.appendChild(el("div", "name", t("warnTitle")));
    warn.appendChild(el("p", "", t("warnPublic")));
    warn.appendChild(el("p", "", t("warnPrivate")));
    var ackLabel = el("label", "ack");
    var ack = document.createElement("input");
    ack.type = "checkbox";
    ackLabel.appendChild(ack);
    ackLabel.appendChild(el("span", "", t("warnAck")));
    warn.appendChild(ackLabel);
    var submitActions = el("div", "actions");
    var submitBtn = actionButton(t("submit"), "ok", async function () {
      showMsg("");
      if (state.dirty || inv.status !== "draft") { showMsg(t("needSaveFirst"), "info"); return; }
      try {
        await api("/api/v1/my/inventions/" + encodeURIComponent(inv.id) + "/submit", { method: "POST", body: "{}" });
        showMsg(t("submittedOk"), "ok");
        go("space");
      } catch (e) { showMsg(errText(e)); }
    });
    submitBtn.disabled = true;
    ack.onchange = function () { submitBtn.disabled = !ack.checked; };
    submitActions.appendChild(submitBtn);
    warn.appendChild(submitActions);
    card.appendChild(warn);
  }
  view.appendChild(card);
  window.scrollTo(0, 0);
}
function renderMedia(box, inv, locked) {
  box.textContent = "";
  if (!state.media.length) { box.appendChild(el("div", "meta", t("noMedia"))); return; }
  state.media.forEach(function (m) {
    var isPublic = m.access === "public";
    if (isPublic && m.mime && m.mime.indexOf("image/") === 0) {
      var img = document.createElement("img");
      img.className = "photo"; img.alt = m.filename || t("publicPhoto"); img.loading = "lazy"; img.src = m.url;
      box.appendChild(img);
      box.appendChild(el("div", "meta", t("publicPhoto") + " · " + (m.filename || "")));
    } else {
      var a = el("a", "doc", (isPublic ? t("publicPhoto") : t("privateDoc")) + " · " + (m.filename || t("openDoc")));
      a.href = m.url; a.target = "_blank"; a.rel = "noopener";
      box.appendChild(a);
    }
    if (!locked) {
      var actions = el("div", "actions");
      actions.appendChild(confirmButton(t("remove"), "bad", async function () {
        try {
          await api("/api/v1/my/inventions/" + encodeURIComponent(inv.id) + "/media/" + encodeURIComponent(m.id), { method: "DELETE" });
          showMsg(t("done"), "ok");
          loadMedia(box, inv, locked);
        } catch (e) { showMsg(errText(e)); }
      }));
      box.appendChild(actions);
    }
  });
}
async function loadMedia(box, inv, locked) {
  try {
    var data = await api("/api/v1/my/inventions/" + encodeURIComponent(inv.id) + "/media");
    state.media = data.data || [];
    renderMedia(box, inv, locked);
  } catch (e) {
    box.textContent = "";
    box.appendChild(el("div", "meta", errText(e)));
  }
}
// ---------- Session / nav ----------
async function checkSession() {
  try {
    var data = await api("/api/v1/auth/me");
    state.me = data.data;
    if (!state.me.roles) state.me.roles = [state.me.role];
  } catch (e) { state.me = null; }
  applyStatic();
}
document.getElementById("brand").onclick = function () { go("home"); };
document.getElementById("navCatalogue").onclick = function () { go("home"); };
document.getElementById("navSpace").onclick = function () { go("space"); };
document.getElementById("navAdmin").onclick = function () { window.location.href = "/admin"; };
document.getElementById("navLogin").onclick = function () { go("login"); };
document.getElementById("navRegister").onclick = function () { go("register"); };
document.getElementById("navLogout").onclick = async function () {
  try { await api("/api/v1/auth/logout", { method: "POST", body: "{}" }); } catch (e) {}
  state.me = null;
  go("home");
};
document.getElementById("langBtn").onclick = function () {
  lang = lang === "fr" ? "en" : "fr";
  try { localStorage.setItem("inventafrik-lang", lang); } catch (e) {}
  state.domains = state.domains; // domain names re-render from API data
  go(state.view === "space" && state.editing ? "space" : state.view);
};
var initial = window.location.pathname;
checkSession().then(function () {
  if (initial === "/inscription") go("register");
  else if (initial === "/connexion") go(state.me ? "space" : "login");
  else if (initial === "/mon-espace") go(state.me ? "space" : "login");
  else if (initial === "/conditions" || initial === "/terms") go("legal:terms");
  else if (initial === "/confidentialite" || initial === "/privacy") go("legal:privacy");
  else if (initial === "/mentions-legales" || initial === "/legal-notice") go("legal:notice");
  else if (initial === "/contact") go("legal:contact");
  else go("home");
});
</script>
</body>
</html>`;
}

const PUBLIC_PATHS = new Set(["/", "/inscription", "/connexion", "/mon-espace",
  "/conditions", "/terms", "/confidentialite", "/privacy",
  "/mentions-legales", "/legal-notice", "/contact"]);

export function routePublicPage(request, url) {
  if (!PUBLIC_PATHS.has(url.pathname)) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: { "content-type": "application/json; charset=utf-8", allow: "GET, HEAD", "cache-control": "no-store" },
    });
  }
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const headers = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-robots-tag": "noindex, nofollow",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": [
      "default-src 'none'",
      `script-src 'nonce-${nonce}'`,
      `style-src 'nonce-${nonce}'`,
      "img-src 'self'",
      "connect-src 'self'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
  };
  return new Response(request.method === "HEAD" ? null : pageHtml(nonce), { status: 200, headers });
}
