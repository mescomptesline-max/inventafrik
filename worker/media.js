import { digest, json, rateLimit, readCookie, sameOrigin } from "./auth.js";

// Invention media on R2 (phase 10).
//
// Schema (verified on staging D1, backup 2026-12-14): invention_media(id,
// invention_id FK CASCADE, media_kind CHECK image|video|document|other,
// access_level CHECK public|authenticated|restricted, bucket_name CHECK
// inventafrik-staging-public|inventafrik-staging-private, object_key,
// original_filename, mime_type, size_bytes, uploaded_by FK RESTRICT,
// created_at, UNIQUE(bucket_name, object_key)). No migration needed.
// NOTE: bucket names are frozen in the CHECK constraint; a production
// bucket rename will need a schema migration at that time.
//
// Rules:
// - Upload/delete only by the ACTIVE owner (inventor/admin role) while the
//   invention is editable (draft/rejected); pending_review/published are
//   locked (409), exactly like text editing. Another user's invention or
//   media is indistinguishable from a missing one (404).
// - Public media = images only (jpeg/png/webp, 5 MiB) in PUBLIC_MEDIA,
//   access_level 'public'. Private documents = pdf + images (10 MiB) in
//   PRIVATE_DOCUMENTS, access_level 'restricted'. SVG is refused (script
//   injection risk when served inline). The declared MIME must match the
//   binary signature (magic bytes); the object key is server-generated.
// - Reading goes through the Worker only (no public bucket URL):
//   GET /api/v1/media/:mediaId/content
//   * public media: anyone, but ONLY once the invention is published;
//     before that, owner/admin preview only, everyone else gets 404.
//   * restricted media: active owner or admin with a session; anonymous
//     and other users get the same 404 as a missing media.
// - At most 12 media per invention; uploads are rate-limited per user
//   (auth_rate_limits guard: 8 uploads / 15 min, then 429).

const PUBLIC_BUCKET = "inventafrik-staging-public";
const PRIVATE_BUCKET = "inventafrik-staging-private";
const MAX_MEDIA_PER_INVENTION = 12;
const MIB = 1024 * 1024;

const TYPES = {
  "image/jpeg": { ext: "jpg", kind: "image", maxBytes: 5 * MIB, access: ["public", "private"],
    signature: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", kind: "image", maxBytes: 5 * MIB, access: ["public", "private"],
    signature: (b) => b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v) },
  "image/webp": { ext: "webp", kind: "image", maxBytes: 5 * MIB, access: ["public", "private"],
    signature: (b) => b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP" },
  "application/pdf": { ext: "pdf", kind: "document", maxBytes: 10 * MIB, access: ["private"],
    signature: (b) => b.length >= 5 && ascii(b, 0, 5) === "%PDF-" },
};

function ascii(bytes, from, to) {
  return String.fromCharCode(...bytes.slice(from, to));
}

function cleanFilename(name) {
  const base = String(name ?? "").split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"]/g, "").trim().slice(0, 120);
  return cleaned || "fichier";
}

function dispositionFilename(name) {
  const asciiOnly = cleanFilename(name)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 100);
  return asciiOnly || "fichier";
}

// Session resolution returning roles; null when anonymous/invalid. Unlike
// the write guard, reading public media must work without a session.
async function sessionUser(request, env) {
  const token = readCookie(request);
  if (!token || token.length > 100) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.account_status AS status FROM auth_sessions s
     JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ? LIMIT 1`
  ).bind(await digest(token), new Date().toISOString()).first();
  if (!row) return null;
  const roleRows = await env.DB.prepare("SELECT role FROM user_roles WHERE user_id=?").bind(row.id).all();
  return { id: row.id, status: row.status, roles: (roleRows.results ?? []).map((r) => r.role) };
}

async function requireWriter(request, env) {
  const user = await sessionUser(request, env);
  if (!user) return { response: json({ error: "unauthorized" }, 401) };
  if (user.status !== "active") return { response: json({ error: "account_not_active", status: user.status }, 403) };
  if (!user.roles.includes("inventor") && !user.roles.includes("admin")) {
    return { response: json({ error: "inventor_required" }, 403) };
  }
  return { user };
}

async function loadOwnedInvention(env, userId, id) {
  return env.DB.prepare(
    "SELECT id, publication_status AS status FROM inventions WHERE id=? AND inventor_user_id=? LIMIT 1"
  ).bind(id, userId).first();
}

const MEDIA_COLUMNS = `m.id, m.media_kind AS kind, m.access_level AS accessLevel, m.original_filename AS filename,
  m.mime_type AS mime, m.size_bytes AS size, m.created_at AS createdAt`;

function presentMedia(row) {
  return {
    id: row.id, kind: row.kind,
    access: row.accessLevel === "public" ? "public" : "private",
    filename: row.filename, mime: row.mime, size: row.size,
    url: `/api/v1/media/${row.id}/content`, createdAt: row.createdAt,
  };
}

async function handleUpload(request, env, inventionId) {
  const { user, response } = await requireWriter(request, env);
  if (response) return response;
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const invention = await loadOwnedInvention(env, user.id, inventionId);
  if (!invention) return json({ error: "invention_not_found" }, 404);
  if (!["draft", "rejected"].includes(invention.status)) {
    return json({ error: "invention_locked", status: invention.status }, 409);
  }
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > 11 * MIB) return json({ error: "file_too_large", maxBytes: 10 * MIB }, 413);

  let form;
  try { form = await request.formData(); } catch { return json({ error: "invalid_multipart" }, 400); }
  const access = form.get("access") ?? "public";
  if (access !== "public" && access !== "private") return json({ error: "invalid_access" }, 400);
  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") return json({ error: "file_required" }, 400);

  const type = TYPES[file.type];
  if (!type || !type.access.includes(access)) {
    return json({ error: "unsupported_media_type", mime: file.type || null, access }, 415);
  }
  if (file.size === 0) return json({ error: "empty_file" }, 400);
  if (file.size > type.maxBytes) return json({ error: "file_too_large", maxBytes: type.maxBytes }, 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length !== file.size || bytes.length > type.maxBytes) {
    return json({ error: "file_too_large", maxBytes: type.maxBytes }, 413);
  }
  if (!type.signature(bytes)) return json({ error: "file_signature_mismatch", mime: file.type }, 415);

  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM invention_media WHERE invention_id=?")
    .bind(inventionId).first();
  if ((count?.total ?? 0) >= MAX_MEDIA_PER_INVENTION) {
    return json({ error: "media_limit_reached", max: MAX_MEDIA_PER_INVENTION }, 409);
  }
  if (!(await rateLimit(env.DB, `media-upload:${user.id}`, Date.now()))) {
    return json({ error: "rate_limited" }, 429);
  }

  const bucket = access === "public" ? env.PUBLIC_MEDIA : env.PRIVATE_DOCUMENTS;
  if (!bucket) return json({ error: "storage_unavailable" }, 503);
  const mediaId = crypto.randomUUID();
  const objectKey = `inventions/${inventionId}/${mediaId}.${type.ext}`;
  const filename = cleanFilename(file.name);
  const now = new Date().toISOString();
  await bucket.put(objectKey, bytes, { httpMetadata: { contentType: file.type } });
  try {
    await env.DB.prepare(
      `INSERT INTO invention_media(id,invention_id,media_kind,access_level,bucket_name,object_key,
         original_filename,mime_type,size_bytes,uploaded_by,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(mediaId, inventionId, type.kind, access === "public" ? "public" : "restricted",
      access === "public" ? PUBLIC_BUCKET : PRIVATE_BUCKET, objectKey,
      filename, file.type, bytes.length, user.id, now).run();
  } catch (error) {
    // Never leave an unreachable orphan object behind a failed insert.
    await bucket.delete(objectKey).catch(() => {});
    throw error;
  }
  return json({ data: presentMedia({
    id: mediaId, kind: type.kind, accessLevel: access === "public" ? "public" : "restricted",
    filename, mime: file.type, size: bytes.length, createdAt: now,
  }) }, 201);
}

async function listMedia(env, inventionId) {
  const rows = await env.DB.prepare(
    `SELECT ${MEDIA_COLUMNS} FROM invention_media m WHERE m.invention_id=? ORDER BY m.created_at ASC, m.id ASC`
  ).bind(inventionId).all();
  return (rows.results ?? []).map(presentMedia);
}

async function handleListMine(request, env, inventionId) {
  const { user, response } = await requireWriter(request, env);
  if (response) return response;
  const invention = await loadOwnedInvention(env, user.id, inventionId);
  if (!invention) return json({ error: "invention_not_found" }, 404);
  const data = await listMedia(env, inventionId);
  return json({ data, meta: { total: data.length, max: MAX_MEDIA_PER_INVENTION } });
}

async function handleListAdmin(request, env, inventionId) {
  const user = await sessionUser(request, env);
  if (!user) return json({ error: "unauthorized" }, 401);
  if (user.status !== "active" || !user.roles.includes("admin")) {
    return json({ error: "admin_required" }, 403);
  }
  const invention = await env.DB.prepare("SELECT id FROM inventions WHERE id=? LIMIT 1").bind(inventionId).first();
  if (!invention) return json({ error: "invention_not_found" }, 404);
  const data = await listMedia(env, inventionId);
  return json({ data, meta: { total: data.length, max: MAX_MEDIA_PER_INVENTION } });
}

async function handleDelete(request, env, inventionId, mediaId) {
  const { user, response } = await requireWriter(request, env);
  if (response) return response;
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const invention = await loadOwnedInvention(env, user.id, inventionId);
  if (!invention) return json({ error: "invention_not_found" }, 404);
  if (!["draft", "rejected"].includes(invention.status)) {
    return json({ error: "invention_locked", status: invention.status }, 409);
  }
  const media = await env.DB.prepare(
    "SELECT id, bucket_name AS bucketName, object_key AS objectKey FROM invention_media WHERE id=? AND invention_id=? LIMIT 1"
  ).bind(mediaId, inventionId).first();
  if (!media) return json({ error: "media_not_found" }, 404);
  // Row first: if the object deletion then fails, the orphan object is
  // unreachable (no row points to it). R2 delete is idempotent.
  const result = await env.DB.prepare("DELETE FROM invention_media WHERE id=? AND invention_id=?")
    .bind(mediaId, inventionId).run();
  if (!result?.meta?.changes) return json({ error: "media_not_found" }, 404);
  const bucket = media.bucketName === PUBLIC_BUCKET ? env.PUBLIC_MEDIA : env.PRIVATE_DOCUMENTS;
  await bucket?.delete(media.objectKey).catch(() => {});
  return json({ data: { id: mediaId, deleted: true } });
}

async function handleContent(request, env, mediaId) {
  const media = await env.DB.prepare(
    `SELECT m.id, m.access_level AS accessLevel, m.bucket_name AS bucketName, m.object_key AS objectKey,
       m.original_filename AS filename, m.mime_type AS mime, m.size_bytes AS size,
       i.inventor_user_id AS ownerId, i.publication_status AS status
     FROM invention_media m JOIN inventions i ON i.id = m.invention_id WHERE m.id=? LIMIT 1`
  ).bind(mediaId).first();
  if (!media) return json({ error: "media_not_found" }, 404);

  const isPublic = media.accessLevel === "public";
  if (!isPublic || media.status !== "published") {
    const user = await sessionUser(request, env);
    const allowed = user && user.status === "active" &&
      (user.id === media.ownerId || user.roles.includes("admin"));
    // Indistinguishable from a missing media for everyone else.
    if (!allowed) return json({ error: "media_not_found" }, 404);
  }

  const bucket = media.bucketName === PUBLIC_BUCKET ? env.PUBLIC_MEDIA : env.PRIVATE_DOCUMENTS;
  const object = bucket ? await bucket.get(media.objectKey) : null;
  if (!object) return json({ error: "media_not_found" }, 404);
  const headers = {
    "content-type": media.mime || "application/octet-stream",
    "x-content-type-options": "nosniff",
    "content-disposition": `${isPublic ? "inline" : "attachment"}; filename="${dispositionFilename(media.filename)}"`,
    "cache-control": isPublic && media.status === "published"
      ? "public, max-age=300"
      : "private, no-store",
  };
  if (media.size != null) headers["content-length"] = String(media.size);
  return new Response(object.body, { status: 200, headers });
}

export async function routeMedia(request, env, url) {
  const { pathname } = url;
  const mine = pathname.match(/^\/api\/v1\/my\/inventions\/([A-Za-z0-9-]{1,64})\/media(?:\/([A-Za-z0-9-]{1,64}))?$/);
  if (mine) {
    const [, inventionId, mediaId] = mine;
    if (mediaId) {
      if (request.method !== "DELETE") return json({ error: "method_not_allowed" }, 405, { allow: "DELETE" });
      return handleDelete(request, env, inventionId, mediaId);
    }
    if (request.method === "POST") return handleUpload(request, env, inventionId);
    if (request.method === "GET") return handleListMine(request, env, inventionId);
    return json({ error: "method_not_allowed" }, 405, { allow: "GET, POST" });
  }
  const admin = pathname.match(/^\/api\/v1\/admin\/inventions\/([A-Za-z0-9-]{1,64})\/media$/);
  if (admin) {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { allow: "GET" });
    return handleListAdmin(request, env, admin[1]);
  }
  const content = pathname.match(/^\/api\/v1\/media\/([A-Za-z0-9-]{1,64})\/content$/);
  if (content) {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { allow: "GET" });
    return handleContent(request, env, content[1]);
  }
  return null;
}
