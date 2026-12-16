import { digest, json, readCookie, sameOrigin } from "./auth.js";

// Inventions write path (phase 9).
//
// Schema (verified on staging D1, backup 2026-12-14): inventions(id,
// inventor_user_id, domain_id, country_code, title, slug UNIQUE,
// public_summary, full_description, problem_statement, solution_description,
// innovation_stage CHECK concept|prototype|tested|market_ready|commercialized,
// publication_status CHECK draft|pending_review|published|rejected|archived,
// moderation_note, published_at, created_at, updated_at). No migration is
// needed for this slice; 'archived' is reserved for a later owner/admin
// action and is not reachable here.
//
// Rules:
// - Only an authenticated, ACTIVE account holding the 'inventor' role (or
//   'admin', so the platform owner can test) may create/edit/submit.
//   A session belonging to a pending/suspended/rejected account gets
//   403 account_not_active; no/invalid session gets 401.
// - Strict ownership: another user's invention is indistinguishable from a
//   missing one (404), including published ones on the /my endpoints.
// - Lifecycle: draft --submit--> pending_review --approve--> published
//                                  pending_review --reject--> rejected
//                                  rejected --edit--> draft (note kept
//                                  until resubmission clears it)
//   Editing/deleting is allowed in draft (and rejected for edit/delete);
//   pending_review and published are locked for the owner.
// - Every transition is a conditional UPDATE (status checked in SQL), so a
//   concurrent change yields 409 instead of a false success. Admin
//   decisions write audit_logs AND moderation_actions in the same batch.

const STAGES = new Set(["concept", "prototype", "tested", "market_ready", "commercialized"]);
const OWNER_STATUSES = new Set(["draft", "pending_review", "published", "rejected", "archived", "all"]);

const LIMITS = {
  title: { min: 3, max: 160 },
  summary: { min: 20, max: 600 },
  description: { min: 50, max: 10000 },
  problem: { min: 0, max: 5000 },
  solution: { min: 0, max: 5000 },
  reason: { min: 3, max: 1000 },
};

function safeInt(value, fallback, min, max) {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : null;
}

function slugify(title) {
  const base = title
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 80).replace(/-+$/g, "");
  return base || "invention";
}

async function uniqueSlug(env, title) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const suffix = [...crypto.getRandomValues(new Uint8Array(3))]
      .map((b) => b.toString(16).padStart(2, "0")).join("");
    const slug = `${slugify(title)}-${suffix}`;
    const clash = await env.DB.prepare("SELECT 1 AS found FROM inventions WHERE slug=? LIMIT 1").bind(slug).first();
    if (!clash) return slug;
  }
  return `${slugify(title)}-${crypto.randomUUID().slice(0, 8)}`;
}

// Session lookup that distinguishes "no session" (401) from "session but
// account not active" (403), unlike currentUser() which folds both into
// null. Role check is done against user_roles so multi-role accounts work.
async function requireUser(request, env, { roles }) {
  const token = readCookie(request);
  if (!token || token.length > 100) return { response: json({ error: "unauthorized" }, 401) };
  const tokenHash = await digest(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.display_name AS name, u.account_status AS status
     FROM auth_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.expires_at > ? LIMIT 1`
  ).bind(tokenHash, new Date().toISOString()).first();
  if (!row) return { response: json({ error: "unauthorized" }, 401) };
  if (row.status !== "active") return { response: json({ error: "account_not_active", status: row.status }, 403) };
  const roleRows = await env.DB.prepare("SELECT role FROM user_roles WHERE user_id=?").bind(row.id).all();
  const userRoles = (roleRows.results ?? []).map((r) => r.role);
  if (!roles.some((role) => userRoles.includes(role))) {
    return { response: json({ error: roles.includes("admin") && roles.length === 1 ? "admin_required" : "inventor_required" }, 403) };
  }
  return { user: { ...row, roles: userRoles } };
}

const requireInventor = (request, env) => requireUser(request, env, { roles: ["inventor", "admin"] });
const requireAdmin = (request, env) => requireUser(request, env, { roles: ["admin"] });

function validateFields(body, { partial }) {
  const fields = {};
  const errors = {};
  const text = (key, column, { min, max }, required) => {
    if (!(key in body)) {
      if (required && !partial) errors[key] = "required";
      return;
    }
    const value = cleanText(body[key]);
    if (value === null || value === "") {
      if (required) errors[key] = "required";
      else fields[column] = null;
      return;
    }
    if (value.length < min || value.length > max) { errors[key] = `length_${min}_${max}`; return; }
    fields[column] = value;
  };
  text("title", "title", LIMITS.title, true);
  text("summary", "public_summary", LIMITS.summary, true);
  text("description", "full_description", LIMITS.description, true);
  text("problem", "problem_statement", LIMITS.problem, false);
  text("solution", "solution_description", LIMITS.solution, false);
  if ("countryCode" in body) {
    const value = cleanText(body.countryCode);
    if (!value) fields.country_code = null;
    else if (!/^[A-Za-z]{2}$/.test(value)) errors.countryCode = "invalid_country_code";
    else fields.country_code = value.toUpperCase();
  }
  if ("stage" in body) {
    const value = cleanText(body.stage);
    if (!value) fields.innovation_stage = null;
    else if (!STAGES.has(value)) errors.stage = "invalid_stage";
    else fields.innovation_stage = value;
  }
  if ("domainId" in body) {
    const value = cleanText(body.domainId);
    fields.domain_id = value || null;
  }
  return { fields, errors };
}

async function domainIsActive(env, domainId) {
  const row = await env.DB.prepare("SELECT 1 AS found FROM invention_domains WHERE id=? AND is_active=1 LIMIT 1").bind(domainId).first();
  return Boolean(row);
}

const OWNER_COLUMNS = `i.id, i.title, i.slug, i.public_summary AS summary, i.full_description AS description,
  i.problem_statement AS problem, i.solution_description AS solution, i.country_code AS countryCode,
  i.innovation_stage AS stage, i.publication_status AS status, i.moderation_note AS moderationNote,
  i.published_at AS publishedAt, i.created_at AS createdAt, i.updated_at AS updatedAt,
  i.domain_id AS domainId, d.name_fr AS domainFr, d.name_en AS domainEn, d.slug AS domainSlug`;

async function loadOwned(env, userId, id) {
  return env.DB.prepare(
    `SELECT ${OWNER_COLUMNS} FROM inventions i LEFT JOIN invention_domains d ON d.id = i.domain_id
     WHERE i.id = ? AND i.inventor_user_id = ? LIMIT 1`
  ).bind(id, userId).first();
}

async function readBody(request) {
  try { return await request.json(); } catch { return null; }
}

async function handleCreate(request, env) {
  const { user, response } = await requireInventor(request, env);
  if (response) return response;
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const body = await readBody(request);
  if (!body) return json({ error: "invalid_json" }, 400);
  const { fields, errors } = validateFields(body, { partial: false });
  if (fields.domain_id && !(await domainIsActive(env, fields.domain_id))) errors.domainId = "unknown_or_inactive_domain";
  if (Object.keys(errors).length) return json({ error: "invalid_invention_data", fields: errors }, 400);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const slug = await uniqueSlug(env, fields.title);
  await env.DB.prepare(
    `INSERT INTO inventions(id,inventor_user_id,domain_id,country_code,title,slug,public_summary,full_description,
       problem_statement,solution_description,innovation_stage,publication_status,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,'draft',?,?)`
  ).bind(
    id, user.id, fields.domain_id ?? null, fields.country_code ?? null, fields.title, slug,
    fields.public_summary, fields.full_description, fields.problem_statement ?? null,
    fields.solution_description ?? null, fields.innovation_stage ?? null, now, now
  ).run();
  return json({ data: await loadOwned(env, user.id, id) }, 201);
}

async function handleListMine(request, env, url) {
  const { user, response } = await requireInventor(request, env);
  if (response) return response;
  const status = url.searchParams.get("status") ?? "all";
  if (!OWNER_STATUSES.has(status)) return json({ error: "invalid_status_filter" }, 400);
  const page = safeInt(url.searchParams.get("page"), 1, 1, 100000);
  const limit = safeInt(url.searchParams.get("limit"), 25, 1, 100);
  const offset = (page - 1) * limit;
  const where = status === "all" ? "i.inventor_user_id = ?" : "i.inventor_user_id = ? AND i.publication_status = ?";
  const params = status === "all" ? [user.id] : [user.id, status];
  const count = await env.DB.prepare(`SELECT COUNT(*) AS total FROM inventions i WHERE ${where}`).bind(...params).first();
  const rows = await env.DB.prepare(
    `SELECT ${OWNER_COLUMNS} FROM inventions i LEFT JOIN invention_domains d ON d.id = i.domain_id
     WHERE ${where} ORDER BY i.updated_at DESC, i.id ASC LIMIT ? OFFSET ?`
  ).bind(...params, limit, offset).all();
  return json({ data: rows.results ?? [], meta: { page, limit, total: count?.total ?? 0, pages: Math.ceil((count?.total ?? 0) / limit), status } });
}

async function handleGetMine(request, env, id) {
  const { user, response } = await requireInventor(request, env);
  if (response) return response;
  const invention = await loadOwned(env, user.id, id);
  if (!invention) return json({ error: "invention_not_found" }, 404);
  return json({ data: invention });
}

async function handleUpdate(request, env, id) {
  const { user, response } = await requireInventor(request, env);
  if (response) return response;
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const existing = await loadOwned(env, user.id, id);
  if (!existing) return json({ error: "invention_not_found" }, 404);
  if (!["draft", "rejected"].includes(existing.status)) {
    return json({ error: "invention_locked", status: existing.status }, 409);
  }
  const body = await readBody(request);
  if (!body) return json({ error: "invalid_json" }, 400);
  const { fields, errors } = validateFields(body, { partial: true });
  if (fields.domain_id && !(await domainIsActive(env, fields.domain_id))) errors.domainId = "unknown_or_inactive_domain";
  if (Object.keys(errors).length) return json({ error: "invalid_invention_data", fields: errors }, 400);
  if (!Object.keys(fields).length) return json({ data: existing });
  const now = new Date().toISOString();
  const assignments = Object.keys(fields).map((column) => `${column}=?`);
  // Editing a rejected invention returns it to draft; the moderation note
  // stays visible until resubmission so the owner keeps the reason in view.
  const result = await env.DB.prepare(
    `UPDATE inventions SET ${assignments.join(",")}, publication_status='draft', updated_at=?
     WHERE id=? AND inventor_user_id=? AND publication_status IN ('draft','rejected')`
  ).bind(...Object.values(fields), now, id, user.id).run();
  if (!result?.meta?.changes) {
    const current = await loadOwned(env, user.id, id);
    if (!current) return json({ error: "invention_not_found" }, 404);
    return json({ error: "invention_locked", status: current.status }, 409);
  }
  return json({ data: await loadOwned(env, user.id, id) });
}

async function handleDelete(request, env, id) {
  const { user, response } = await requireInventor(request, env);
  if (response) return response;
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const existing = await loadOwned(env, user.id, id);
  if (!existing) return json({ error: "invention_not_found" }, 404);
  if (!["draft", "rejected"].includes(existing.status)) {
    return json({ error: "invention_locked", status: existing.status }, 409);
  }
  // Collect media objects first: the FK cascade removes the rows, but R2
  // objects must be deleted explicitly (phase 10) or they would orphan.
  const media = await env.DB.prepare(
    "SELECT bucket_name AS bucketName, object_key AS objectKey FROM invention_media WHERE invention_id=?"
  ).bind(id).all();
  const result = await env.DB.prepare(
    "DELETE FROM inventions WHERE id=? AND inventor_user_id=? AND publication_status IN ('draft','rejected')"
  ).bind(id, user.id).run();
  if (!result?.meta?.changes) return json({ error: "invention_locked", status: existing.status }, 409);
  for (const row of media.results ?? []) {
    const bucket = row.bucketName === "inventafrik-staging-public" ? env.PUBLIC_MEDIA : env.PRIVATE_DOCUMENTS;
    await bucket?.delete(row.objectKey).catch(() => {});
  }
  return json({ data: { id, deleted: true } });
}

async function handleSubmit(request, env, id) {
  const { user, response } = await requireInventor(request, env);
  if (response) return response;
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const existing = await loadOwned(env, user.id, id);
  if (!existing) return json({ error: "invention_not_found" }, 404);
  if (existing.status !== "draft") {
    return json({ error: "invalid_status_transition", status: existing.status, action: "submit" }, 409);
  }
  const missing = {};
  if (!existing.domainId) missing.domainId = "required_for_review";
  else if (!(await domainIsActive(env, existing.domainId))) missing.domainId = "unknown_or_inactive_domain";
  if (!existing.countryCode) missing.countryCode = "required_for_review";
  if (!existing.stage) missing.stage = "required_for_review";
  if (Object.keys(missing).length) return json({ error: "invention_incomplete", fields: missing }, 400);
  const now = new Date().toISOString();
  const results = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO audit_logs(id,actor_user_id,action,resource_type,resource_id,metadata_json,created_at)
       SELECT ?,?,'invention.submit','invention',?, ?, ?
       WHERE EXISTS (SELECT 1 FROM inventions WHERE id=? AND inventor_user_id=? AND publication_status='draft')`
    ).bind(crypto.randomUUID(), user.id, id, JSON.stringify({ from: "draft", to: "pending_review" }), now, id, user.id),
    env.DB.prepare(
      `UPDATE inventions SET publication_status='pending_review', moderation_note=NULL, updated_at=?
       WHERE id=? AND inventor_user_id=? AND publication_status='draft'`
    ).bind(now, id, user.id),
  ]);
  if (!results?.[1]?.meta?.changes) {
    const current = await loadOwned(env, user.id, id);
    if (!current) return json({ error: "invention_not_found" }, 404);
    return json({ error: "invalid_status_transition", status: current.status, action: "submit" }, 409);
  }
  return json({ data: await loadOwned(env, user.id, id) });
}

// --- Admin moderation -------------------------------------------------------

const ADMIN_COLUMNS = `${OWNER_COLUMNS}, i.inventor_user_id AS inventorUserId,
  u.display_name AS inventorName, u.email AS inventorEmail`;

async function handleAdminList(request, env, url) {
  const { response } = await requireAdmin(request, env);
  if (response) return response;
  const status = url.searchParams.get("status") ?? "pending_review";
  if (!OWNER_STATUSES.has(status)) return json({ error: "invalid_status_filter" }, 400);
  const page = safeInt(url.searchParams.get("page"), 1, 1, 100000);
  const limit = safeInt(url.searchParams.get("limit"), 25, 1, 100);
  const offset = (page - 1) * limit;
  const where = status === "all" ? "1=1" : "i.publication_status = ?";
  const params = status === "all" ? [] : [status];
  const count = await env.DB.prepare(`SELECT COUNT(*) AS total FROM inventions i WHERE ${where}`).bind(...params).first();
  const rows = await env.DB.prepare(
    `SELECT ${ADMIN_COLUMNS} FROM inventions i
     LEFT JOIN invention_domains d ON d.id = i.domain_id
     LEFT JOIN users u ON u.id = i.inventor_user_id
     WHERE ${where} ORDER BY i.updated_at ASC, i.id ASC LIMIT ? OFFSET ?`
  ).bind(...params, limit, offset).all();
  return json({ data: rows.results ?? [], meta: { page, limit, total: count?.total ?? 0, pages: Math.ceil((count?.total ?? 0) / limit), status } });
}

async function handleAdminGet(request, env, id) {
  const { response } = await requireAdmin(request, env);
  if (response) return response;
  const row = await env.DB.prepare(
    `SELECT ${ADMIN_COLUMNS} FROM inventions i
     LEFT JOIN invention_domains d ON d.id = i.domain_id
     LEFT JOIN users u ON u.id = i.inventor_user_id
     WHERE i.id = ? LIMIT 1`
  ).bind(id).first();
  if (!row) return json({ error: "invention_not_found" }, 404);
  return json({ data: row });
}

async function handleAdminDecision(request, env, id, action) {
  const { user: admin, response } = await requireAdmin(request, env);
  if (response) return response;
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  let reason = null;
  if (action === "reject") {
    const body = await readBody(request);
    reason = cleanText(body?.reason);
    if (!reason || reason.length < LIMITS.reason.min || reason.length > LIMITS.reason.max) {
      return json({ error: "reason_required", fields: { reason: `length_${LIMITS.reason.min}_${LIMITS.reason.max}` } }, 400);
    }
  }
  const existing = await env.DB.prepare("SELECT publication_status AS status FROM inventions WHERE id=? LIMIT 1").bind(id).first();
  if (!existing) return json({ error: "invention_not_found" }, 404);
  if (existing.status !== "pending_review") {
    return json({ error: "invalid_status_transition", status: existing.status, action }, 409);
  }
  const now = new Date().toISOString();
  const to = action === "approve" ? "published" : "rejected";
  // Audit + moderation journal + transition in ONE batch, each guarded by
  // the pending_review condition so a concurrent decision leaves no false
  // journal entry and yields 409.
  const guard = "WHERE EXISTS (SELECT 1 FROM inventions WHERE id=? AND publication_status='pending_review')";
  const results = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO audit_logs(id,actor_user_id,action,resource_type,resource_id,metadata_json,created_at)
       SELECT ?,?,?,'invention',?,?,? ${guard}`
    ).bind(crypto.randomUUID(), admin.id, `invention.${action}`, id,
      JSON.stringify({ from: "pending_review", to, ...(reason ? { reason } : {}) }), now, id),
    env.DB.prepare(
      `INSERT INTO moderation_actions(id,target_type,target_id,moderator_user_id,action,reason,created_at)
       SELECT ?,'invention',?,?,?,?,? ${guard}`
    ).bind(crypto.randomUUID(), id, admin.id, action, reason, now, id),
    action === "approve"
      ? env.DB.prepare(
          `UPDATE inventions SET publication_status='published', published_at=?, moderation_note=NULL, updated_at=?
           WHERE id=? AND publication_status='pending_review'`
        ).bind(now, now, id)
      : env.DB.prepare(
          `UPDATE inventions SET publication_status='rejected', moderation_note=?, updated_at=?
           WHERE id=? AND publication_status='pending_review'`
        ).bind(reason, now, id),
  ]);
  if (!results?.[2]?.meta?.changes) {
    const current = await env.DB.prepare("SELECT publication_status AS status FROM inventions WHERE id=? LIMIT 1").bind(id).first();
    if (!current) return json({ error: "invention_not_found" }, 404);
    return json({ error: "invalid_status_transition", status: current.status, action }, 409);
  }
  return json({ data: { id, status: to, action, ...(action === "approve" ? { publishedAt: now } : { moderationNote: reason }) } });
}

export async function routeInventions(request, env, url) {
  const { pathname } = url;
  if (pathname === "/api/v1/my/inventions") {
    if (request.method === "POST") return handleCreate(request, env);
    if (request.method === "GET") return handleListMine(request, env, url);
    return json({ error: "method_not_allowed" }, 405, { allow: "GET, POST" });
  }
  const mine = pathname.match(/^\/api\/v1\/my\/inventions\/([A-Za-z0-9-]{1,64})(?:\/(submit))?$/);
  if (mine) {
    const [, id, action] = mine;
    if (action === "submit") {
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { allow: "POST" });
      return handleSubmit(request, env, id);
    }
    if (request.method === "GET") return handleGetMine(request, env, id);
    if (request.method === "PATCH") return handleUpdate(request, env, id);
    if (request.method === "DELETE") return handleDelete(request, env, id);
    return json({ error: "method_not_allowed" }, 405, { allow: "GET, PATCH, DELETE" });
  }
  if (pathname === "/api/v1/admin/inventions") {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { allow: "GET" });
    return handleAdminList(request, env, url);
  }
  const admin = pathname.match(/^\/api\/v1\/admin\/inventions\/([A-Za-z0-9-]{1,64})(?:\/(approve|reject))?$/);
  if (admin) {
    const [, id, action] = admin;
    if (action) {
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { allow: "POST" });
      return handleAdminDecision(request, env, id, action);
    }
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { allow: "GET" });
    return handleAdminGet(request, env, id);
  }
  return null;
}
