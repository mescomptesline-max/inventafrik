import { currentUser, json, sameOrigin } from "./auth.js";

// Identity administration (phase 8).
//
// Approval rule decided by Bonaventure on 2026-12-14: manual approval is
// mandatory for EVERY role (inventor, investor, partner) before login at
// launch. Registration already creates accounts as 'pending' and login
// already refuses non-active accounts; these endpoints provide the missing
// approval process.
//
// Account statuses: 'pending', 'active' and 'suspended' are the values used
// across the codebase. No refusal value existed, so 'rejected' is introduced
// here, consistent with invention/verification/proposal statuses elsewhere in
// the project. The staging D1 schema was verified read-only on 2026-12-14:
// users.account_status has a CHECK constraint
// ('pending','active','suspended','closed') that would REFUSE 'rejected'.
// Migration worker/0003_account_status_rejected.sql extends it and MUST be
// applied before this Worker is deployed (see docs/PHASE8_IDENTITY.md).
//
// Audit trail: every admin decision (approve, reject, suspend, reactivate,
// revoke-sessions) writes one audit_logs row in the SAME env.DB.batch() as
// the transition/revocation, so the journal and the decision succeed or fail
// together (D1 batch is transactional). Columns verified on staging
// 2026-12-14: audit_logs(id, actor_user_id, action, resource_type,
// resource_id, metadata_json, created_at).

const LISTABLE_STATUSES = new Set(["pending", "active", "suspended", "rejected", "all"]);

// action -> { from, to, revokeSessions }
const TRANSITIONS = {
  approve: { from: "pending", to: "active", revokeSessions: false },
  reject: { from: "pending", to: "rejected", revokeSessions: true },
  suspend: { from: "active", to: "suspended", revokeSessions: true },
  reactivate: { from: "suspended", to: "active", revokeSessions: false },
};

function safeInt(value, fallback, min, max) {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

// Returns { admin } or { response } with 401 (no session) / 403 (non-admin).
// currentUser() already requires account_status='active' and orders roles so
// 'admin' wins for multi-role accounts.
async function requireAdmin(request, env) {
  const user = await currentUser(request, env);
  if (!user) return { response: json({ error: "unauthorized" }, 401) };
  if (user.role !== "admin") return { response: json({ error: "admin_required" }, 403) };
  return { admin: user };
}

async function handleListUsers(request, env, url) {
  const { response } = await requireAdmin(request, env);
  if (response) return response;
  const status = url.searchParams.get("status") ?? "pending";
  if (!LISTABLE_STATUSES.has(status)) return json({ error: "invalid_status_filter" }, 400);
  const page = safeInt(url.searchParams.get("page"), 1, 1, 100000);
  const limit = safeInt(url.searchParams.get("limit"), 25, 1, 100);
  const offset = (page - 1) * limit;
  const where = status === "all" ? "" : "WHERE u.account_status = ?";
  const params = status === "all" ? [] : [status];
  const count = await env.DB.prepare(`SELECT COUNT(*) AS total FROM users u ${where}`).bind(...params).first();
  // Safe fields only: never password_hash or other credentials.
  const rows = await env.DB.prepare(
    `SELECT u.id, u.email, u.display_name AS name, u.account_status AS status,
       u.created_at AS createdAt, u.updated_at AS updatedAt, u.last_login_at AS lastLoginAt,
       p.country_code AS countryCode, p.city, p.organization_name AS organization,
       GROUP_CONCAT(r.role) AS roles
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     LEFT JOIN user_roles r ON r.user_id = u.id
     ${where}
     GROUP BY u.id
     ORDER BY u.created_at ASC, u.id ASC
     LIMIT ? OFFSET ?`
  ).bind(...params, limit, offset).all();
  const data = (rows.results ?? []).map((row) => ({
    ...row,
    roles: row.roles ? String(row.roles).split(",") : [],
  }));
  return json({ data, meta: { page, limit, total: count?.total ?? 0, pages: Math.ceil((count?.total ?? 0) / limit), status } });
}

async function loadTarget(env, id) {
  const target = await env.DB.prepare("SELECT id, account_status AS status FROM users WHERE id=? LIMIT 1").bind(id).first();
  if (!target) return null;
  const adminRole = await env.DB.prepare("SELECT 1 AS found FROM user_roles WHERE user_id=? AND role='admin' LIMIT 1").bind(id).first();
  return { ...target, isAdmin: Boolean(adminRole) };
}

// Audit insert for a status transition, guarded by the same condition as
// the transition itself: the row is only written if the account is still in
// the 'from' status when the batch runs, so a concurrent change that makes
// the transition fail (409) never leaves a false journal entry. It is placed
// first in the batch; if it fails, the whole batch (transition included)
// rolls back.
function auditTransitionStatement(env, admin, id, action, rule, now) {
  return env.DB.prepare(
    `INSERT INTO audit_logs(id,actor_user_id,action,resource_type,resource_id,metadata_json,created_at)
     SELECT ?,?,?,'user',?,?,?
     WHERE EXISTS (SELECT 1 FROM users WHERE id=? AND account_status=?)`
  ).bind(
    crypto.randomUUID(), admin.id, `user.${action}`, id,
    JSON.stringify({ from: rule.from, to: rule.to }), now, id, rule.from
  );
}

async function transition(request, env, id, action) {
  const { admin, response } = await requireAdmin(request, env);
  if (response) return response;
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const rule = TRANSITIONS[action];
  if ((action === "suspend" || action === "reject") && id === admin.id) {
    return json({ error: "cannot_act_on_own_account" }, 403);
  }
  const target = await loadTarget(env, id);
  if (!target) return json({ error: "user_not_found" }, 404);
  if ((action === "suspend" || action === "reject") && target.isAdmin) {
    // Protects against locking the platform out of its only admin account.
    return json({ error: "admin_account_protected" }, 403);
  }
  if (target.status !== rule.from) {
    return json({ error: "invalid_status_transition", status: target.status, action }, 409);
  }
  const now = new Date().toISOString();
  const statements = [
    auditTransitionStatement(env, admin, id, action, rule, now),
    // Conditional update: if the status changed concurrently, 0 rows change
    // and the caller gets a 409 instead of a false success.
    env.DB.prepare("UPDATE users SET account_status=?,updated_at=? WHERE id=? AND account_status=?").bind(rule.to, now, id, rule.from),
  ];
  if (rule.revokeSessions) {
    statements.push(env.DB.prepare("DELETE FROM auth_sessions WHERE user_id=?").bind(id));
  }
  const results = await env.DB.batch(statements);
  if (!results?.[1]?.meta?.changes) {
    const current = await loadTarget(env, id);
    if (!current) return json({ error: "user_not_found" }, 404);
    return json({ error: "invalid_status_transition", status: current.status, action }, 409);
  }
  return json({ data: { id, status: rule.to, action } });
}

async function handleRevokeSessions(request, env, id) {
  const { admin, response } = await requireAdmin(request, env);
  if (response) return response;
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const target = await loadTarget(env, id);
  if (!target) return json({ error: "user_not_found" }, 404);
  const now = new Date().toISOString();
  // Audit and revocation in one batch: the journal row counts the sessions
  // about to be deleted, and if the audit insert fails nothing is revoked.
  const results = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO audit_logs(id,actor_user_id,action,resource_type,resource_id,metadata_json,created_at)
       SELECT ?,?,?,'user',?,
         json_object('status', ?, 'sessionsRevoked',
           (SELECT COUNT(*) FROM auth_sessions WHERE user_id=?)), ?
       WHERE EXISTS (SELECT 1 FROM users WHERE id=?)`
    ).bind(crypto.randomUUID(), admin.id, "user.revoke_sessions", id, target.status, id, now, id),
    env.DB.prepare("DELETE FROM auth_sessions WHERE user_id=?").bind(id),
  ]);
  return json({ data: { id, sessionsRevoked: results?.[1]?.meta?.changes ?? 0 } });
}

export async function routeAdmin(request, env, url) {
  const { pathname } = url;
  if (pathname === "/api/v1/admin/users") {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { allow: "GET" });
    return handleListUsers(request, env, url);
  }
  const match = pathname.match(/^\/api\/v1\/admin\/users\/([A-Za-z0-9-]{1,64})\/(approve|reject|suspend|reactivate|revoke-sessions)$/);
  if (match) {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { allow: "POST" });
    const [, id, action] = match;
    if (action === "revoke-sessions") return handleRevokeSessions(request, env, id);
    return transition(request, env, id, action);
  }
  if (pathname.startsWith("/api/v1/admin/")) return json({ error: "not_found" }, 404);
  return null;
}
