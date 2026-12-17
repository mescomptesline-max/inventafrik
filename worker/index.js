import { routeAuth } from "./auth.js";
import { routeAdmin } from "./admin.js";
import { routeInventions } from "./inventions.js";
import { routeMedia } from "./media.js";
import { routeAdminPage } from "./admin-page.js";
import { routePublicPage } from "./public-page.js";
import { routeBrand } from "./brand.js";
import { routeConnections } from "./connections.js";
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "x-content-type-options": "nosniff" };

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } });
}

function corsHeaders(origin) {
  // Public read-only catalogue endpoints. No credentials or state-changing CORS methods.
  const allowed = origin && /^https:\/\/(localhost|[a-z0-9-]+\.(workers\.dev|pages\.dev))$/i.test(origin) ? origin : "*";
  return {
    "access-control-allow-origin": allowed,
    "access-control-allow-methods": "GET, HEAD, OPTIONS",
    "access-control-allow-headers": "content-type",
    "vary": "origin",
  };
}

function safeInt(value, fallback, min, max) {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function slugPath(pathname) {
  const match = pathname.match(/^\/api\/v1\/inventions\/([a-z0-9][a-z0-9-]{0,119})$/i);
  return match?.[1] ?? null;
}

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(request.headers.get("origin"));
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      const adminPageResponse = routeAdminPage(request, url);
      if (adminPageResponse) return adminPageResponse;
      const publicPageResponse = routePublicPage(request, url);
      if (publicPageResponse) return publicPageResponse;
      const brandResponse = routeBrand(request, url);
      if (brandResponse) return brandResponse;
      const authResponse = await routeAuth(request, env, url.pathname);
      if (authResponse) return authResponse;
      const inventionsResponse = await routeInventions(request, env, url);
      if (inventionsResponse) return inventionsResponse;
      const connectionsResponse = await routeConnections(request, env, url);
      if (connectionsResponse) return connectionsResponse;
      const mediaResponse = await routeMedia(request, env, url);
      if (mediaResponse) return mediaResponse;
      const adminResponse = await routeAdmin(request, env, url);
      if (adminResponse) return adminResponse;
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ error: "method_not_allowed" }, 405, { allow: "GET, HEAD, OPTIONS", ...cors });
      }
      if (url.pathname === "/health" || url.pathname === "/api/health") {
        const row = await env.DB.prepare("SELECT 1 AS ok").first();
        return json({ ok: row?.ok === 1, service: "inventafrik-api", environment: "staging", database: row?.ok === 1 ? "connected" : "unavailable" }, row?.ok === 1 ? 200 : 503, { "cache-control": "no-store", ...cors });
      }

      if (url.pathname === "/api/v1/domains") {
        const result = await env.DB.prepare(
          "SELECT id, name_fr AS nameFr, name_en AS nameEn, slug, parent_id AS parentId FROM invention_domains WHERE is_active = 1 ORDER BY name_fr ASC"
        ).all();
        return json({ data: result.results ?? [], meta: { count: result.results?.length ?? 0 } }, 200, { "cache-control": "public, max-age=300, stale-while-revalidate=600", ...cors });
      }

      if (url.pathname === "/api/v1/inventions") {
        const page = safeInt(url.searchParams.get("page"), 1, 1, 100000);
        const limit = safeInt(url.searchParams.get("limit"), 12, 1, 48);
        const offset = (page - 1) * limit;
        const conditions = ["i.publication_status = 'published'"];
        const params = [];
        const domain = url.searchParams.get("domain");
        const country = url.searchParams.get("country");
        const stage = url.searchParams.get("stage");
        const q = url.searchParams.get("q");
        if (domain && domain.length <= 120) { conditions.push("d.slug = ?"); params.push(domain); }
        if (country && /^[A-Za-z]{2}$/.test(country)) { conditions.push("i.country_code = ?"); params.push(country.toUpperCase()); }
        const stages = ["concept", "prototype", "tested", "market_ready", "commercialized"];
        if (stage && stages.includes(stage)) { conditions.push("i.innovation_stage = ?"); params.push(stage); }
        if (q && q.trim().length >= 2 && q.length <= 100) {
          conditions.push("(i.title LIKE ? ESCAPE '\\' OR i.public_summary LIKE ? ESCAPE '\\')");
          const term = `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;
          params.push(term, term);
        }
        const where = conditions.join(" AND ");
        const count = await env.DB.prepare(`SELECT COUNT(*) AS total FROM inventions i LEFT JOIN invention_domains d ON d.id = i.domain_id WHERE ${where}`).bind(...params).first();
        // Cover = first public image, exposed only because the catalogue
        // itself is restricted to published inventions (see conditions);
        // the media content route re-checks publication before serving.
        const rows = await env.DB.prepare(
          `SELECT i.id, i.slug, i.title, i.public_summary AS summary, i.country_code AS countryCode, i.innovation_stage AS stage, i.published_at AS publishedAt, d.name_fr AS domainFr, d.name_en AS domainEn, d.slug AS domainSlug,
             (SELECT m.id FROM invention_media m WHERE m.invention_id = i.id AND m.access_level = 'public' AND m.bucket_name = 'inventafrik-staging-public' AND m.media_kind = 'image' ORDER BY m.created_at ASC, m.id ASC LIMIT 1) AS coverMediaId
           FROM inventions i LEFT JOIN invention_domains d ON d.id = i.domain_id WHERE ${where} ORDER BY i.published_at DESC, i.created_at DESC LIMIT ? OFFSET ?`
        ).bind(...params, limit, offset).all();
        const data = (rows.results ?? []).map((row) => ({
          ...row,
          coverUrl: row.coverMediaId ? `/api/v1/media/${row.coverMediaId}/content` : null,
        }));
        return json({ data, meta: { page, limit, total: count?.total ?? 0, pages: Math.ceil((count?.total ?? 0) / limit) } }, 200, { "cache-control": "public, max-age=60, stale-while-revalidate=120", ...cors });
      }

      const slug = slugPath(url.pathname);
      if (slug) {
        const item = await env.DB.prepare(
          "SELECT i.id, i.slug, i.title, i.public_summary AS summary, i.full_description AS description, i.problem_statement AS problem, i.solution_description AS solution, i.country_code AS countryCode, i.innovation_stage AS stage, i.published_at AS publishedAt, d.name_fr AS domainFr, d.name_en AS domainEn, d.slug AS domainSlug FROM inventions i LEFT JOIN invention_domains d ON d.id = i.domain_id WHERE i.slug = ? AND i.publication_status = 'published' LIMIT 1"
        ).bind(slug).first();
        if (!item) return json({ error: "not_found" }, 404, { "cache-control": "no-store", ...cors });
        const media = await env.DB.prepare(
          "SELECT id, media_kind AS kind, object_key AS objectKey, original_filename AS filename, mime_type AS mime FROM invention_media WHERE invention_id = ? AND access_level = 'public' AND bucket_name = 'inventafrik-staging-public' ORDER BY created_at ASC"
        ).bind(item.id).all();
        return json({ data: { ...item, media: media.results ?? [] } }, 200, { "cache-control": "public, max-age=60, stale-while-revalidate=120", ...cors });
      }

      return json({ error: "not_found" }, 404, cors);
    } catch (error) {
      console.error(JSON.stringify({ level: "error", message: "api_request_failed", path: url.pathname, error: error instanceof Error ? error.message : "unknown" }));
      return json({ error: "internal_error" }, 500, { "cache-control": "no-store", ...cors });
    }
  },
};

export default worker;
