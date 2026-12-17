import { digest, json, readCookie, sameOrigin } from "./auth.js";

// Matching (phase 15): favorites, expressions of interest, messaging
// after acceptance, in-app notifications. No email channel yet.
//
// Privacy rules:
// - Favorites are private: no public counter, only the owner lists them.
// - Before acceptance, the inventor sees only the sender's display name,
//   role (investor/partner) and country. Never email, phone, city or
//   organization. The same applies in reverse.
// - Messaging exists only inside a conversation created by accepting an
//   interest, between its two members. Admins have NO access to message
//   content through this API (no admin route reads messages).
// - Strict ownership: another user's interest/conversation is 404.
// - Interest sender must hold the investor or partner role (multi-role
//   accounts included); inventor-only and admin-only accounts cannot
//   express interest. Nobody can express interest in their own invention.

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const INTEREST_MESSAGE_MAX = 1000;
const MESSAGE_MAX = 2000;

async function requireActive(request, env) {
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
  return { user: { ...row, roles: (roleRows.results ?? []).map((r) => r.role) } };
}

async function readBody(request) {
  try { return await request.json(); } catch { return null; }
}

// Fixed-window limiter on auth_rate_limits (same table as auth/media).
async function limited(db, key, max, now) {
  const keyHash = await digest(key);
  const row = await db.prepare("SELECT attempts, window_started_at AS w FROM auth_rate_limits WHERE key_hash=?").bind(keyHash).first();
  if (!row || now - Date.parse(row.w) > 15 * 60 * 1000) {
    await db.prepare("INSERT INTO auth_rate_limits(key_hash, attempts, window_started_at, blocked_until) VALUES(?,1,?,NULL) ON CONFLICT(key_hash) DO UPDATE SET attempts=1, window_started_at=excluded.window_started_at, blocked_until=NULL")
      .bind(keyHash, new Date(now).toISOString()).run();
    return false;
  }
  const attempts = Number(row.attempts) + 1;
  await db.prepare("UPDATE auth_rate_limits SET attempts=? WHERE key_hash=?").bind(attempts, keyHash).run();
  return attempts > max;
}

function notifyStmt(env, { userId, type, actorId, inventionId, interestId, conversationId }) {
  return env.DB.prepare(
    "INSERT INTO notifications(id,user_id,type,actor_user_id,invention_id,interest_id,conversation_id) VALUES(?,?,?,?,?,?,?)"
  ).bind(crypto.randomUUID(), userId, type, actorId ?? null, inventionId ?? null, interestId ?? null, conversationId ?? null);
}

function auditStmt(env, actorId, action, resourceId, metadata) {
  return env.DB.prepare(
    "INSERT INTO audit_logs(id,actor_user_id,action,resource_type,resource_id,metadata_json) VALUES(?,?,?,?,?,?)"
  ).bind(crypto.randomUUID(), actorId, action, "expression_of_interest", resourceId, JSON.stringify(metadata ?? {}));
}

async function publishedInvention(env, id) {
  return env.DB.prepare(
    "SELECT id, inventor_user_id AS inventorId, title, slug FROM inventions WHERE id=? AND publication_status='published' LIMIT 1"
  ).bind(id).first();
}

// ---------- Favorites ----------
async function handleFavoriteToggle(request, env, inventionId, add) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const inv = await publishedInvention(env, inventionId);
  if (!inv) return json({ error: "invention_not_found" }, 404);
  if (add) {
    await env.DB.prepare("INSERT OR IGNORE INTO favorites(user_id,invention_id) VALUES(?,?)").bind(user.id, inventionId).run();
  } else {
    await env.DB.prepare("DELETE FROM favorites WHERE user_id=? AND invention_id=?").bind(user.id, inventionId).run();
  }
  return json({ data: { inventionId, favorite: add } });
}

async function handleFavoritesList(request, env) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const rows = await env.DB.prepare(
    `SELECT i.id, i.slug, i.title, i.public_summary AS summary, i.country_code AS countryCode,
       i.innovation_stage AS stage, i.publication_status AS status, f.created_at AS favoritedAt,
       d.name_fr AS domainFr, d.name_en AS domainEn,
       (SELECT m.id FROM invention_media m WHERE m.invention_id=i.id AND m.access_level='public'
          AND m.bucket_name='inventafrik-staging-public' AND m.media_kind='image'
          ORDER BY m.created_at ASC, m.id ASC LIMIT 1) AS coverMediaId
     FROM favorites f JOIN inventions i ON i.id=f.invention_id
     LEFT JOIN invention_domains d ON d.id=i.domain_id
     WHERE f.user_id=? ORDER BY f.created_at DESC LIMIT 100`
  ).bind(user.id).all();
  const data = (rows.results ?? []).map((r) => ({ ...r, coverUrl: r.coverMediaId ? `/api/v1/media/${r.coverMediaId}/content` : null }));
  return json({ data });
}

async function handleConnectionState(request, env, inventionId) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const inv = await publishedInvention(env, inventionId);
  if (!inv) return json({ error: "invention_not_found" }, 404);
  const fav = await env.DB.prepare("SELECT 1 AS found FROM favorites WHERE user_id=? AND invention_id=?").bind(user.id, inventionId).first();
  const interest = await env.DB.prepare("SELECT id, status FROM expressions_of_interest WHERE invention_id=? AND investor_user_id=?").bind(inventionId, user.id).first();
  return json({ data: {
    favorite: Boolean(fav),
    isOwn: inv.inventorId === user.id,
    canExpressInterest: inv.inventorId !== user.id && (user.roles.includes("investor") || user.roles.includes("partner")),
    interest: interest ?? null,
  } });
}

// ---------- Interests ----------
async function handleInterestCreate(request, env) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  if (!user.roles.includes("investor") && !user.roles.includes("partner")) {
    return json({ error: "investor_or_partner_required" }, 403);
  }
  const body = await readBody(request);
  const inventionId = typeof body?.inventionId === "string" ? body.inventionId : "";
  if (!ID_RE.test(inventionId)) return json({ error: "invalid_invention_id" }, 400);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (message.length > INTEREST_MESSAGE_MAX) return json({ error: "message_too_long", max: INTEREST_MESSAGE_MAX }, 400);
  const inv = await publishedInvention(env, inventionId);
  if (!inv) return json({ error: "invention_not_found" }, 404);
  if (inv.inventorId === user.id) return json({ error: "own_invention" }, 403);
  if (await limited(env.DB, `interest:${user.id}`, 8, Date.now())) {
    return json({ error: "rate_limited" }, 429, { "retry-after": "900" });
  }
  const existing = await env.DB.prepare(
    "SELECT id, status FROM expressions_of_interest WHERE invention_id=? AND investor_user_id=?"
  ).bind(inventionId, user.id).first();
  const now = new Date().toISOString();
  if (existing && ["submitted", "viewed", "accepted"].includes(existing.status)) {
    return json({ error: "interest_already_exists", status: existing.status }, 409);
  }
  if (existing) {
    // Declined/withdrawn: re-expressing reopens the same row (UNIQUE couple).
    const updated = await env.DB.batch([
      env.DB.prepare("UPDATE expressions_of_interest SET status='submitted', message=?, updated_at=? WHERE id=? AND status IN ('declined','withdrawn')")
        .bind(message || null, now, existing.id),
      notifyStmt(env, { userId: inv.inventorId, type: "interest_received", actorId: user.id, inventionId, interestId: existing.id }),
      auditStmt(env, user.id, "interest.reexpressed", existing.id, { inventionId }),
    ]);
    if (!updated?.[0]?.meta?.changes) return json({ error: "interest_already_exists" }, 409);
    return json({ data: { id: existing.id, status: "submitted" } }, 201);
  }
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO expressions_of_interest(id,invention_id,investor_user_id,message,status) VALUES(?,?,?,?,'submitted')")
      .bind(id, inventionId, user.id, message || null),
    notifyStmt(env, { userId: inv.inventorId, type: "interest_received", actorId: user.id, inventionId, interestId: id }),
    auditStmt(env, user.id, "interest.expressed", id, { inventionId }),
  ]);
  return json({ data: { id, status: "submitted" } }, 201);
}

const SENDER_PUBLIC = `u.display_name AS senderName, p.country_code AS senderCountry,
  (SELECT GROUP_CONCAT(role) FROM user_roles WHERE user_id=u.id AND role IN ('investor','partner')) AS senderRoles`;

async function handleInterestsSent(request, env) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const rows = await env.DB.prepare(
    `SELECT e.id, e.status, e.message, e.created_at AS createdAt, e.updated_at AS updatedAt,
       i.id AS inventionId, i.slug AS inventionSlug, i.title AS inventionTitle,
       owner.display_name AS inventorName, op.country_code AS inventorCountry,
       cl.conversation_id AS conversationId
     FROM expressions_of_interest e
     JOIN inventions i ON i.id=e.invention_id
     JOIN users owner ON owner.id=i.inventor_user_id
     LEFT JOIN profiles op ON op.user_id=owner.id
     LEFT JOIN conversation_links cl ON cl.interest_id=e.id
     WHERE e.investor_user_id=? ORDER BY e.created_at DESC LIMIT 100`
  ).bind(user.id).all();
  return json({ data: rows.results ?? [] });
}

async function handleInterestsReceived(request, env) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const rows = await env.DB.prepare(
    `SELECT e.id, e.status, e.message, e.created_at AS createdAt, e.updated_at AS updatedAt,
       i.id AS inventionId, i.slug AS inventionSlug, i.title AS inventionTitle,
       ${SENDER_PUBLIC}, cl.conversation_id AS conversationId
     FROM expressions_of_interest e
     JOIN inventions i ON i.id=e.invention_id
     JOIN users u ON u.id=e.investor_user_id
     LEFT JOIN profiles p ON p.user_id=u.id
     LEFT JOIN conversation_links cl ON cl.interest_id=e.id
     WHERE i.inventor_user_id=? ORDER BY e.created_at DESC LIMIT 100`
  ).bind(user.id).all();
  return json({ data: rows.results ?? [] });
}

async function loadInterest(env, id) {
  return env.DB.prepare(
    `SELECT e.id, e.status, e.invention_id AS inventionId, e.investor_user_id AS senderId,
       i.inventor_user_id AS inventorId, i.title AS inventionTitle
     FROM expressions_of_interest e JOIN inventions i ON i.id=e.invention_id WHERE e.id=? LIMIT 1`
  ).bind(id).first();
}

async function handleInterestDecision(request, env, id, action) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const interest = await loadInterest(env, id);
  const isOwner = interest && interest.inventorId === user.id;
  const isSender = interest && interest.senderId === user.id;
  if (!interest || (action === "withdraw" ? !isSender : !isOwner)) {
    return json({ error: "interest_not_found" }, 404);
  }
  if (!["submitted", "viewed"].includes(interest.status)) {
    return json({ error: "invalid_status_transition", status: interest.status }, 409);
  }
  const now = new Date().toISOString();
  if (action === "withdraw") {
    const updated = await env.DB.batch([
      env.DB.prepare("UPDATE expressions_of_interest SET status='withdrawn', updated_at=? WHERE id=? AND status IN ('submitted','viewed')").bind(now, id),
      auditStmt(env, user.id, "interest.withdrawn", id, {}),
    ]);
    if (!updated?.[0]?.meta?.changes) return json({ error: "invalid_status_transition", status: interest.status }, 409);
    return json({ data: { id, status: "withdrawn" } });
  }
  if (action === "decline") {
    const updated = await env.DB.batch([
      env.DB.prepare("UPDATE expressions_of_interest SET status='declined', updated_at=? WHERE id=? AND status IN ('submitted','viewed')").bind(now, id),
      notifyStmt(env, { userId: interest.senderId, type: "interest_declined", actorId: user.id, inventionId: interest.inventionId, interestId: id }),
      auditStmt(env, user.id, "interest.declined", id, {}),
    ]);
    if (!updated?.[0]?.meta?.changes) return json({ error: "invalid_status_transition", status: interest.status }, 409);
    return json({ data: { id, status: "declined" } });
  }
  // accept: open the conversation between the two parties, atomically.
  const conversationId = crypto.randomUUID();
  const updated = await env.DB.batch([
    env.DB.prepare("UPDATE expressions_of_interest SET status='accepted', updated_at=? WHERE id=? AND status IN ('submitted','viewed')").bind(now, id),
    env.DB.prepare("INSERT INTO conversations(id,subject,created_by) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM expressions_of_interest WHERE id=? AND status='accepted')")
      .bind(conversationId, interest.inventionTitle, user.id, id),
    env.DB.prepare("INSERT INTO conversation_links(conversation_id,interest_id,invention_id) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM conversations WHERE id=?)")
      .bind(conversationId, id, interest.inventionId, conversationId),
    env.DB.prepare("INSERT INTO conversation_members(conversation_id,user_id) SELECT ?,? WHERE EXISTS (SELECT 1 FROM conversations WHERE id=?)")
      .bind(conversationId, interest.inventorId, conversationId),
    env.DB.prepare("INSERT INTO conversation_members(conversation_id,user_id) SELECT ?,? WHERE EXISTS (SELECT 1 FROM conversations WHERE id=?)")
      .bind(conversationId, interest.senderId, conversationId),
    notifyStmt(env, { userId: interest.senderId, type: "interest_accepted", actorId: user.id, inventionId: interest.inventionId, interestId: id, conversationId }),
    auditStmt(env, user.id, "interest.accepted", id, { conversationId }),
  ]);
  if (!updated?.[0]?.meta?.changes) return json({ error: "invalid_status_transition", status: interest.status }, 409);
  return json({ data: { id, status: "accepted", conversationId } });
}

// ---------- Conversations / messages ----------
async function loadConversation(env, id, userId) {
  return env.DB.prepare(
    `SELECT c.id, c.subject, c.last_message_at AS lastMessageAt,
       cl.invention_id AS inventionId, cl.blocked_by AS blockedBy, cl.blocked_at AS blockedAt,
       i.title AS inventionTitle, i.slug AS inventionSlug,
       other.id AS otherId, other.display_name AS otherName
     FROM conversations c
     JOIN conversation_links cl ON cl.conversation_id=c.id
     JOIN inventions i ON i.id=cl.invention_id
     JOIN conversation_members me ON me.conversation_id=c.id AND me.user_id=?
     JOIN conversation_members om ON om.conversation_id=c.id AND om.user_id<>?
     JOIN users other ON other.id=om.user_id
     WHERE c.id=? LIMIT 1`
  ).bind(userId, userId, id).first();
}

async function handleConversationsList(request, env) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const rows = await env.DB.prepare(
    `SELECT c.id, c.subject, c.last_message_at AS lastMessageAt,
       cl.invention_id AS inventionId, cl.blocked_by AS blockedBy,
       i.title AS inventionTitle, other.display_name AS otherName,
       (SELECT COUNT(*) FROM messages m WHERE m.conversation_id=c.id AND m.sender_user_id<>?
          AND (me.last_read_at IS NULL OR m.created_at > me.last_read_at)) AS unreadCount,
       (SELECT m.body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS lastMessage
     FROM conversations c
     JOIN conversation_links cl ON cl.conversation_id=c.id
     JOIN inventions i ON i.id=cl.invention_id
     JOIN conversation_members me ON me.conversation_id=c.id AND me.user_id=?
     JOIN conversation_members om ON om.conversation_id=c.id AND om.user_id<>?
     JOIN users other ON other.id=om.user_id
     ORDER BY COALESCE(c.last_message_at, c.created_at) DESC LIMIT 100`
  ).bind(user.id, user.id, user.id).all();
  return json({ data: rows.results ?? [] });
}

async function handleMessagesList(request, env, conversationId) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const conv = await loadConversation(env, conversationId, user.id);
  if (!conv) return json({ error: "conversation_not_found" }, 404);
  const rows = await env.DB.prepare(
    `SELECT m.id, m.sender_user_id AS senderId, u.display_name AS senderName, m.body, m.created_at AS createdAt
     FROM messages m JOIN users u ON u.id=m.sender_user_id
     WHERE m.conversation_id=? AND m.deleted_at IS NULL
     ORDER BY m.created_at ASC, m.id ASC LIMIT 500`
  ).bind(conversationId).all();
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE conversation_members SET last_read_at=? WHERE conversation_id=? AND user_id=?").bind(now, conversationId, user.id),
    env.DB.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND conversation_id=? AND type='message_received' AND read_at IS NULL").bind(now, user.id, conversationId),
  ]);
  return json({ data: { conversation: { ...conv, blocked: Boolean(conv.blockedBy), blockedByMe: conv.blockedBy === user.id }, messages: rows.results ?? [] } });
}

async function handleMessageSend(request, env, conversationId) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const conv = await loadConversation(env, conversationId, user.id);
  if (!conv) return json({ error: "conversation_not_found" }, 404);
  if (conv.blockedBy) return json({ error: "conversation_blocked" }, 403);
  const body = await readBody(request);
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  if (!text || text.length > MESSAGE_MAX) return json({ error: "invalid_message", max: MESSAGE_MAX }, 400);
  if (await limited(env.DB, `message:${user.id}`, 60, Date.now())) {
    return json({ error: "rate_limited" }, 429, { "retry-after": "900" });
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO messages(id,conversation_id,sender_user_id,body) VALUES(?,?,?,?)").bind(id, conversationId, user.id, text),
    env.DB.prepare("UPDATE conversations SET last_message_at=? WHERE id=?").bind(now, conversationId),
    env.DB.prepare("UPDATE conversation_members SET last_read_at=? WHERE conversation_id=? AND user_id=?").bind(now, conversationId, user.id),
    notifyStmt(env, { userId: conv.otherId, type: "message_received", actorId: user.id, inventionId: conv.inventionId, conversationId }),
  ]);
  return json({ data: { id, conversationId, body: text, createdAt: now } }, 201);
}

async function handleConversationBlock(request, env, conversationId) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const conv = await loadConversation(env, conversationId, user.id);
  if (!conv) return json({ error: "conversation_not_found" }, 404);
  const now = new Date().toISOString();
  const updated = await env.DB.batch([
    env.DB.prepare("UPDATE conversation_links SET blocked_by=?, blocked_at=? WHERE conversation_id=? AND blocked_by IS NULL").bind(user.id, now, conversationId),
    auditStmt(env, user.id, "conversation.blocked", conversationId, {}),
  ]);
  if (!updated?.[0]?.meta?.changes) return json({ error: "already_blocked" }, 409);
  return json({ data: { conversationId, blocked: true } });
}

// ---------- Notifications ----------
async function handleNotificationsList(request, env) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  const rows = await env.DB.prepare(
    `SELECT n.id, n.type, n.read_at AS readAt, n.created_at AS createdAt,
       n.invention_id AS inventionId, n.interest_id AS interestId, n.conversation_id AS conversationId,
       actor.display_name AS actorName, i.title AS inventionTitle, i.slug AS inventionSlug
     FROM notifications n
     LEFT JOIN users actor ON actor.id=n.actor_user_id
     LEFT JOIN inventions i ON i.id=n.invention_id
     WHERE n.user_id=? ORDER BY n.created_at DESC LIMIT 100`
  ).bind(user.id).all();
  const unread = await env.DB.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL").bind(user.id).first();
  return json({ data: rows.results ?? [], meta: { unread: unread?.n ?? 0 } });
}

async function handleNotificationsReadAll(request, env) {
  const { user, response } = await requireActive(request, env);
  if (response) return response;
  await env.DB.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL")
    .bind(new Date().toISOString(), user.id).run();
  return json({ data: { readAll: true } });
}

export async function routeConnections(request, env, url) {
  const { pathname } = url;
  const fav = pathname.match(/^\/api\/v1\/my\/favorites\/([A-Za-z0-9-]{1,64})$/);
  const state = pathname.match(/^\/api\/v1\/my\/connections\/state\/([A-Za-z0-9-]{1,64})$/);
  const decision = pathname.match(/^\/api\/v1\/my\/interests\/([A-Za-z0-9-]{1,64})\/(accept|decline|withdraw)$/);
  const conv = pathname.match(/^\/api\/v1\/my\/conversations\/([A-Za-z0-9-]{1,64})\/(messages|block)$/);
  const known = pathname === "/api/v1/my/favorites" || fav || state
    || pathname === "/api/v1/my/interests" || pathname === "/api/v1/my/interests/received" || decision
    || pathname === "/api/v1/my/conversations" || conv
    || pathname === "/api/v1/my/notifications" || pathname === "/api/v1/my/notifications/read-all";
  if (!known) return null;
  if (request.method !== "GET" && !sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);

  if (pathname === "/api/v1/my/favorites" && request.method === "GET") return handleFavoritesList(request, env);
  if (fav && request.method === "POST") return handleFavoriteToggle(request, env, fav[1], true);
  if (fav && request.method === "DELETE") return handleFavoriteToggle(request, env, fav[1], false);
  if (state && request.method === "GET") return handleConnectionState(request, env, state[1]);
  if (pathname === "/api/v1/my/interests" && request.method === "POST") return handleInterestCreate(request, env);
  if (pathname === "/api/v1/my/interests" && request.method === "GET") return handleInterestsSent(request, env);
  if (pathname === "/api/v1/my/interests/received" && request.method === "GET") return handleInterestsReceived(request, env);
  if (decision && request.method === "POST") return handleInterestDecision(request, env, decision[1], decision[2]);
  if (pathname === "/api/v1/my/conversations" && request.method === "GET") return handleConversationsList(request, env);
  if (conv && conv[2] === "messages" && request.method === "GET") return handleMessagesList(request, env, conv[1]);
  if (conv && conv[2] === "messages" && request.method === "POST") return handleMessageSend(request, env, conv[1]);
  if (conv && conv[2] === "block" && request.method === "POST") return handleConversationBlock(request, env, conv[1]);
  if (pathname === "/api/v1/my/notifications" && request.method === "GET") return handleNotificationsList(request, env);
  if (pathname === "/api/v1/my/notifications/read-all" && request.method === "POST") return handleNotificationsReadAll(request, env);
  return json({ error: "method_not_allowed" }, 405);
}
