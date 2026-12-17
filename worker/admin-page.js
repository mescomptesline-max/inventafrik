// Admin approval screen (phase 11), served by the Worker itself at GET /admin.
//
// Same-origin by design: the page talks to the existing JSON API
// (/api/v1/auth/login, /me, /api/v1/admin/users, /api/v1/admin/inventions,
// /api/v1/admin/inventions/:id/media, /api/v1/media/:id/content) with the
// HttpOnly session cookie. No new endpoint, no migration, no secret in the
// page; the password is sent once to the login API and never stored.
//
// Security: strict CSP with a per-response nonce (no unsafe-inline),
// no-store, noindex, frame-ancestors 'none'. All API data is rendered with
// textContent/createElement only — never innerHTML — because names, titles
// and descriptions come from users (anti-XSS).

const STRINGS = {
  fr: {
    title: "InventAfrik — Administration",
    loginTitle: "Connexion admin",
    email: "E-mail",
    password: "Mot de passe",
    login: "Se connecter",
    logout: "Déconnexion",
    notAdmin: "Ce compte n'est pas administrateur.",
    accounts: "Comptes",
    inventions: "Inventions",
    pending: "En attente",
    active: "Actifs",
    suspended: "Suspendus",
    rejected: "Rejetés",
    approve: "Approuver",
    reject: "Rejeter",
    suspend: "Suspendre",
    reactivate: "Réactiver",
    revoke: "Révoquer les sessions",
    publish: "Publier",
    loading: "Chargement…",
    emptyAccounts: "Aucun compte dans cette liste.",
    emptyInventions: "Aucune invention en attente de modération.",
    loadMore: "Charger plus",
    confirmQ: "Confirmer ?",
    yes: "Oui, confirmer",
    cancel: "Annuler",
    reasonLabel: "Motif du refus (obligatoire, visible par l'inventeur)",
    reasonMissing: "Écris un motif de refus (3 caractères minimum).",
    back: "Retour à la liste",
    summary: "Résumé",
    description: "Description complète",
    problem: "Problème",
    solution: "Solution",
    media: "Médias",
    noMedia: "Aucun média joint.",
    publicPhoto: "Photo publique",
    privateDoc: "Document privé",
    openDoc: "Ouvrir le document",
    inventor: "Inventeur",
    registeredOn: "Inscrit le",
    submittedOn: "Soumise le",
    done: "Fait.",
    roles: { inventor: "Inventeur", investor: "Investisseur", partner: "Partenaire", admin: "Admin" },
    stages: { concept: "Concept", prototype: "Prototype", tested: "Testé", market_ready: "Prêt pour le marché", commercialized: "Commercialisé" },
    errors: {
      invalid_credentials: "E-mail ou mot de passe incorrect.",
      account_pending_or_suspended: "Compte en attente d'approbation ou suspendu.",
      too_many_attempts: "Trop de tentatives. Réessaie dans 15 minutes.",
      unauthorized: "Session expirée. Reconnecte-toi.",
      admin_required: "Droits admin requis.",
      invalid_status_transition: "Ce compte a déjà changé de statut. Liste actualisée.",
      cannot_act_on_own_account: "Action impossible sur ton propre compte.",
      admin_account_protected: "Un compte admin ne peut pas être suspendu ni rejeté ici.",
      user_not_found: "Compte introuvable. Liste actualisée.",
      invention_not_found: "Invention introuvable. Liste actualisée.",
      reason_required: "Motif de refus obligatoire (3 à 1000 caractères).",
      network: "Réseau indisponible. Réessaie.",
      generic: "Une erreur est survenue. Réessaie.",
    },
  },
  en: {
    title: "InventAfrik — Admin",
    loginTitle: "Admin sign in",
    email: "Email",
    password: "Password",
    login: "Sign in",
    logout: "Sign out",
    notAdmin: "This account is not an administrator.",
    accounts: "Accounts",
    inventions: "Inventions",
    pending: "Pending",
    active: "Active",
    suspended: "Suspended",
    rejected: "Rejected",
    approve: "Approve",
    reject: "Reject",
    suspend: "Suspend",
    reactivate: "Reactivate",
    revoke: "Revoke sessions",
    publish: "Publish",
    loading: "Loading…",
    emptyAccounts: "No account in this list.",
    emptyInventions: "No invention awaiting moderation.",
    loadMore: "Load more",
    confirmQ: "Confirm?",
    yes: "Yes, confirm",
    cancel: "Cancel",
    reasonLabel: "Rejection reason (required, shown to the inventor)",
    reasonMissing: "Write a rejection reason (at least 3 characters).",
    back: "Back to list",
    summary: "Summary",
    description: "Full description",
    problem: "Problem",
    solution: "Solution",
    media: "Media",
    noMedia: "No media attached.",
    publicPhoto: "Public photo",
    privateDoc: "Private document",
    openDoc: "Open document",
    inventor: "Inventor",
    registeredOn: "Registered on",
    submittedOn: "Submitted on",
    done: "Done.",
    roles: { inventor: "Inventor", investor: "Investor", partner: "Partner", admin: "Admin" },
    stages: { concept: "Concept", prototype: "Prototype", tested: "Tested", market_ready: "Market ready", commercialized: "Commercialized" },
    errors: {
      invalid_credentials: "Wrong email or password.",
      account_pending_or_suspended: "Account pending approval or suspended.",
      too_many_attempts: "Too many attempts. Try again in 15 minutes.",
      unauthorized: "Session expired. Sign in again.",
      admin_required: "Admin rights required.",
      invalid_status_transition: "This account already changed status. List refreshed.",
      cannot_act_on_own_account: "You cannot act on your own account.",
      admin_account_protected: "An admin account cannot be suspended or rejected here.",
      user_not_found: "Account not found. List refreshed.",
      invention_not_found: "Invention not found. List refreshed.",
      reason_required: "Rejection reason required (3 to 1000 characters).",
      network: "Network unavailable. Try again.",
      generic: "Something went wrong. Try again.",
    },
  },
};

function pageHtml(nonce) {
  const strings = JSON.stringify(STRINGS).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>InventAfrik — Administration</title>
<style nonce="${nonce}">
:root{--ink:#14213d;--gold:#b8860b;--bg:#f6f4ef;--card:#fff;--muted:#5b6577;--line:#e3ded2;--ok:#157347;--bad:#b02a37;--warn:#9a6a00}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--ink)}
header{background:#0b1f3a;color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px;position:sticky;top:0;z-index:5}
header .brand{font-weight:800;font-size:18px;letter-spacing:.2px;display:flex;align-items:center}header .brand span{color:#e8c15a}header .brand img{height:42px;width:auto;max-width:160px;object-fit:contain;background:#fff;border-radius:9px;padding:3px 7px;display:block}
header .spacer{flex:1}
button{font:inherit;border:0;border-radius:10px;padding:12px 16px;min-height:48px;cursor:pointer;background:#e9e4d8;color:var(--ink);font-weight:600}
button.primary{background:var(--gold);color:#fff}button.ok{background:var(--ok);color:#fff}button.bad{background:var(--bad);color:#fff}
button.ghost{background:transparent;color:#fff;border:1px solid #ffffff66;min-height:40px;padding:8px 12px}
button:disabled{opacity:.55}
main{max-width:640px;margin:0 auto;padding:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:0 0 12px}
label{display:block;font-weight:600;margin:14px 0 6px}
input,textarea{width:100%;padding:13px;border:1px solid #c9c2b2;border-radius:10px;font-size:16px;font:inherit}
.tabs{display:flex;gap:8px;margin:0 0 12px}.tabs button{flex:1}.tabs button[aria-selected="true"]{background:#0b1f3a;color:#fff}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}.chips button{min-height:44px;padding:9px 14px;border-radius:999px}
.chips button[aria-selected="true"]{background:var(--gold);color:#fff}
.name{font-weight:700;font-size:17px;overflow-wrap:anywhere}.meta{color:var(--muted);font-size:14px;margin-top:3px;overflow-wrap:anywhere}
.badge{display:inline-block;background:#efe7d2;color:#6b5200;border-radius:999px;padding:2px 10px;font-size:13px;font-weight:700;margin:6px 6px 0 0}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.actions button{flex:1;min-width:130px}
.msg{border-radius:10px;padding:12px 14px;margin:0 0 12px;font-weight:600}
.msg.err{background:#fbe9eb;color:var(--bad)}.msg.ok{background:#e6f4ec;color:var(--ok)}
.empty{color:var(--muted);text-align:center;padding:28px 8px}
h2{font-size:18px;margin:18px 0 6px}h3{font-size:15px;margin:16px 0 4px;color:var(--muted);text-transform:uppercase;letter-spacing:.4px}
p.body{white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0}
img.photo{width:100%;height:auto;max-height:520px;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:10px;margin-top:8px;display:block}
a.doc{display:block;margin-top:8px;color:var(--gold);font-weight:700;overflow-wrap:anywhere}
.hidden{display:none}
</style>
</head>
<body>
<header>
  <div class="brand"><img id="brandLogo" class="hidden" alt="InventAfrik"><span id="brandText">Invent<span>Afrik</span></span></div>
  <div class="spacer"></div>
  <button id="langBtn" class="ghost" type="button">EN</button>
  <button id="logoutBtn" class="ghost hidden" type="button"></button>
</header>
<main>
  <div id="msg" class="msg hidden" role="status"></div>

  <section id="loginView" class="card hidden">
    <h2 id="loginTitle"></h2>
    <label id="emailLabel" for="email"></label>
    <input id="email" type="email" autocomplete="email" inputmode="email">
    <label id="passwordLabel" for="password"></label>
    <input id="password" type="password" autocomplete="current-password">
    <div class="actions"><button id="loginBtn" class="primary" type="button"></button></div>
  </section>

  <section id="appView" class="hidden">
    <div class="tabs" role="tablist">
      <button id="tabAccounts" type="button" role="tab"></button>
      <button id="tabInventions" type="button" role="tab"></button>
    </div>
    <div id="statusChips" class="chips"></div>
    <div id="list"></div>
    <div class="actions"><button id="moreBtn" class="hidden" type="button"></button></div>
    <div id="detail"></div>
  </section>
</main>
<script nonce="${nonce}">
"use strict";
var STR = ${strings};
var lang = "fr";
try { lang = localStorage.getItem("inventafrik-admin-lang") === "en" ? "en" : "fr"; } catch (e) {}
var state = { me: null, tab: "accounts", status: "pending", page: 1, pages: 1, items: [] };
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
  return STR[lang].errors[code] || STR[lang].errors.generic;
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
function fmtDate(iso) {
  if (!iso) return "";
  var d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB");
}
function applyStatic() {
  document.documentElement.lang = lang;
  document.title = t("title");
  document.getElementById("langBtn").textContent = lang === "fr" ? "EN" : "FR";
  var brandLogo = document.getElementById("brandLogo");
  var brandText = document.getElementById("brandText");
  brandLogo.onload = function () { brandLogo.className = ""; brandText.className = "hidden"; };
  brandLogo.onerror = function () { brandLogo.className = "hidden"; brandText.className = ""; };
  var logoSrc = "/brand/logo-" + lang + ".webp";
  if (brandLogo.getAttribute("src") !== logoSrc) { brandLogo.className = "hidden"; brandText.className = ""; brandLogo.src = logoSrc; }
  document.getElementById("logoutBtn").textContent = t("logout");
  document.getElementById("loginTitle").textContent = t("loginTitle");
  document.getElementById("emailLabel").textContent = t("email");
  document.getElementById("passwordLabel").textContent = t("password");
  document.getElementById("loginBtn").textContent = t("login");
  document.getElementById("tabAccounts").textContent = t("accounts");
  document.getElementById("tabInventions").textContent = t("inventions");
  document.getElementById("moreBtn").textContent = t("loadMore");
  document.getElementById("tabAccounts").setAttribute("aria-selected", state.tab === "accounts" ? "true" : "false");
  document.getElementById("tabInventions").setAttribute("aria-selected", state.tab === "inventions" ? "true" : "false");
  renderChips();
}
function renderChips() {
  var wrap = document.getElementById("statusChips");
  wrap.textContent = "";
  if (state.tab !== "accounts") return;
  ["pending", "active", "suspended", "rejected"].forEach(function (status) {
    var b = el("button", "", t(status));
    b.type = "button";
    b.setAttribute("aria-selected", state.status === status ? "true" : "false");
    b.onclick = function () { state.status = status; loadList(true); };
    wrap.appendChild(b);
  });
}
function confirmAction(btn, run) {
  var original = btn.textContent;
  btn.textContent = t("confirmQ") + " " + original;
  var cancel = el("button", "", t("cancel"));
  cancel.type = "button";
  btn.parentNode.appendChild(cancel);
  btn.onclick = function () { btn.disabled = true; cancel.remove(); run(); };
  cancel.onclick = function () { cancel.remove(); btn.textContent = original; btn.onclick = function () { confirmAction(btn, run); }; };
}
function actionButton(label, cls, run, needsConfirm) {
  var b = el("button", cls, label);
  b.type = "button";
  b.onclick = function () { if (needsConfirm) confirmAction(b, run); else run(); };
  return b;
}
async function decide(path, body) {
  showMsg("");
  try {
    await api(path, { method: "POST", body: JSON.stringify(body || {}) });
    showMsg(t("done"), "ok");
    document.getElementById("detail").textContent = "";
    await loadList(true);
  } catch (e) {
    showMsg(errText(e));
    if (e && (e.error === "invalid_status_transition" || e.error === "user_not_found" || e.error === "invention_not_found")) await loadList(true);
    if (e && e.error === "unauthorized") showLogin();
  }
}
function userCard(user) {
  var card = el("div", "card");
  card.appendChild(el("div", "name", user.name || user.email));
  card.appendChild(el("div", "meta", user.email));
  var place = [user.organization, user.city, user.countryCode].filter(Boolean).join(" · ");
  if (place) card.appendChild(el("div", "meta", place));
  if (user.createdAt) card.appendChild(el("div", "meta", t("registeredOn") + " " + fmtDate(user.createdAt)));
  (user.roles || []).forEach(function (role) {
    card.appendChild(el("span", "badge", STR[lang].roles[role] || role));
  });
  var actions = el("div", "actions");
  var base = "/api/v1/admin/users/" + encodeURIComponent(user.id) + "/";
  var isSelf = state.me && user.id === state.me.id;
  if (user.status === "pending") {
    actions.appendChild(actionButton(t("approve"), "ok", function () { decide(base + "approve"); }, true));
    actions.appendChild(actionButton(t("reject"), "bad", function () { decide(base + "reject"); }, true));
  } else if (user.status === "active" && !isSelf) {
    actions.appendChild(actionButton(t("suspend"), "bad", function () { decide(base + "suspend"); }, true));
    actions.appendChild(actionButton(t("revoke"), "", function () { decide(base + "revoke-sessions"); }, true));
  } else if (user.status === "suspended") {
    actions.appendChild(actionButton(t("reactivate"), "ok", function () { decide(base + "reactivate"); }, true));
  }
  if (actions.childNodes.length) card.appendChild(actions);
  return card;
}
function inventionCard(inv) {
  var card = el("div", "card");
  card.appendChild(el("div", "name", inv.title));
  var domain = lang === "fr" ? inv.domainFr : inv.domainEn;
  var meta = [inv.inventorName, domain, inv.countryCode, STR[lang].stages[inv.stage] || inv.stage].filter(Boolean).join(" · ");
  if (meta) card.appendChild(el("div", "meta", meta));
  if (inv.updatedAt) card.appendChild(el("div", "meta", t("submittedOn") + " " + fmtDate(inv.updatedAt)));
  card.appendChild(el("p", "body", inv.summary || ""));
  var actions = el("div", "actions");
  var open = actionButton(t("description") + " + " + t("media"), "primary", function () { openInvention(inv); }, false);
  actions.appendChild(open);
  card.appendChild(actions);
  return card;
}
async function openInvention(inv) {
  showMsg("");
  var box = document.getElementById("detail");
  box.textContent = "";
  var card = el("div", "card");
  card.appendChild(el("div", "name", inv.title));
  card.appendChild(el("div", "meta", t("inventor") + " : " + (inv.inventorName || "") + (inv.inventorEmail ? " · " + inv.inventorEmail : "")));
  [["summary", inv.summary], ["description", inv.description], ["problem", inv.problem], ["solution", inv.solution]].forEach(function (pair) {
    if (!pair[1]) return;
    card.appendChild(el("h3", "", t(pair[0])));
    card.appendChild(el("p", "body", pair[1]));
  });
  card.appendChild(el("h3", "", t("media")));
  var mediaBox = el("div", "", t("loading"));
  card.appendChild(mediaBox);
  var label = el("label", "", t("reasonLabel"));
  var reason = document.createElement("textarea");
  reason.rows = 3; reason.maxLength = 1000;
  card.appendChild(label); card.appendChild(reason);
  var actions = el("div", "actions");
  var base = "/api/v1/admin/inventions/" + encodeURIComponent(inv.id) + "/";
  actions.appendChild(actionButton(t("publish"), "ok", function () { decide(base + "approve"); }, true));
  actions.appendChild(actionButton(t("reject"), "bad", function () {
    var value = reason.value.trim();
    if (value.length < 3) { showMsg(t("reasonMissing")); reason.focus(); return; }
    decide(base + "reject", { reason: value });
  }, true));
  card.appendChild(actions);
  var back = el("div", "actions");
  back.appendChild(actionButton(t("back"), "", function () { box.textContent = ""; }, false));
  card.appendChild(back);
  box.appendChild(card);
  card.scrollIntoView();
  try {
    var data = await api("/api/v1/admin/inventions/" + encodeURIComponent(inv.id) + "/media");
    mediaBox.textContent = "";
    var items = data.data || [];
    if (!items.length) mediaBox.appendChild(el("div", "meta", t("noMedia")));
    items.forEach(function (m) {
      if (m.access === "public" && m.mime && m.mime.indexOf("image/") === 0) {
        var img = document.createElement("img");
        img.className = "photo"; img.alt = m.filename || t("publicPhoto"); img.src = m.url; img.loading = "lazy";
        mediaBox.appendChild(img);
        mediaBox.appendChild(el("div", "meta", t("publicPhoto") + " · " + (m.filename || "")));
      } else {
        var a = el("a", "doc", t("privateDoc") + " · " + (m.filename || t("openDoc")));
        a.href = m.url; a.target = "_blank"; a.rel = "noopener";
        mediaBox.appendChild(a);
      }
    });
  } catch (e) {
    mediaBox.textContent = "";
    mediaBox.appendChild(el("div", "meta", errText(e)));
  }
}
function renderList() {
  var list = document.getElementById("list");
  list.textContent = "";
  if (!state.items.length) {
    list.appendChild(el("div", "empty", state.tab === "accounts" ? t("emptyAccounts") : t("emptyInventions")));
  }
  state.items.forEach(function (item) {
    list.appendChild(state.tab === "accounts" ? userCard(item) : inventionCard(item));
  });
  var more = document.getElementById("moreBtn");
  more.className = state.page < state.pages ? "" : "hidden";
}
async function loadList(reset) {
  applyStatic();
  if (reset) { state.page = 1; state.items = []; }
  var list = document.getElementById("list");
  if (reset) { list.textContent = ""; list.appendChild(el("div", "empty", t("loading"))); }
  var path = state.tab === "accounts"
    ? "/api/v1/admin/users?status=" + state.status + "&page=" + state.page + "&limit=25"
    : "/api/v1/admin/inventions?status=pending_review&page=" + state.page + "&limit=25";
  try {
    var data = await api(path);
    state.items = state.items.concat(data.data || []);
    state.pages = (data.meta && data.meta.pages) || 1;
    renderList();
  } catch (e) {
    if (e && e.error === "unauthorized") { showLogin(); return; }
    showMsg(errText(e));
    renderList();
  }
}
function showLogin() {
  state.me = null;
  document.getElementById("loginView").className = "card";
  document.getElementById("appView").className = "hidden";
  document.getElementById("logoutBtn").className = "ghost hidden";
  applyStatic();
}
function showApp() {
  document.getElementById("loginView").className = "card hidden";
  document.getElementById("appView").className = "";
  document.getElementById("logoutBtn").className = "ghost";
  loadList(true);
}
async function checkSession() {
  try {
    var data = await api("/api/v1/auth/me");
    var roles = (data.data && data.data.roles) || [data.data && data.data.role];
    if (roles.indexOf("admin") === -1) { showLogin(); showMsg(t("notAdmin")); return; }
    state.me = data.data;
    showApp();
  } catch (e) { showLogin(); }
}
document.getElementById("loginBtn").onclick = async function () {
  showMsg("");
  var btn = this; btn.disabled = true;
  try {
    var data = await api("/api/v1/auth/login", { method: "POST", body: JSON.stringify({
      email: document.getElementById("email").value.trim(),
      password: document.getElementById("password").value
    }) });
    document.getElementById("password").value = "";
    if (!data.data || data.data.role !== "admin") {
      await api("/api/v1/auth/logout", { method: "POST", body: "{}" }).catch(function () {});
      showMsg(t("notAdmin"));
      return;
    }
    await checkSession();
  } catch (e) { showMsg(errText(e)); }
  btn.disabled = false;
};
document.getElementById("password").addEventListener("keydown", function (e) {
  if (e.key === "Enter") document.getElementById("loginBtn").click();
});
document.getElementById("logoutBtn").onclick = async function () {
  try { await api("/api/v1/auth/logout", { method: "POST", body: "{}" }); } catch (e) {}
  showMsg("");
  showLogin();
};
document.getElementById("langBtn").onclick = function () {
  lang = lang === "fr" ? "en" : "fr";
  try { localStorage.setItem("inventafrik-admin-lang", lang); } catch (e) {}
  applyStatic();
  if (state.me) renderList();
};
document.getElementById("tabAccounts").onclick = function () {
  state.tab = "accounts"; document.getElementById("detail").textContent = ""; loadList(true);
};
document.getElementById("tabInventions").onclick = function () {
  state.tab = "inventions"; document.getElementById("detail").textContent = ""; loadList(true);
};
document.getElementById("moreBtn").onclick = function () { state.page += 1; loadList(false); };
applyStatic();
checkSession();
</script>
</body>
</html>`;
}

export function routeAdminPage(request, url) {
  if (url.pathname !== "/admin" && url.pathname !== "/admin/") return null;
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
