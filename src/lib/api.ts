import { NextRequest, NextResponse } from "next/server";
import { ZodError, type z, type ZodTypeAny } from "zod";
import type { Locale, Role } from "@/lib/constants";
import { getUserByToken, SESSION_COOKIE, type SessionUser } from "@/lib/auth";
import { LOCALE_COOKIE, makeT, pickLocale, translate, type TFn } from "@/lib/i18n/core";
import { loadOverrides } from "@/lib/i18n";
import { UploadError } from "@/lib/uploads";
import { zodFields } from "@/lib/validation";

export class ApiError extends Error {
  constructor(public status: number, public code: string, public fields?: Record<string, string>) {
    super(code);
  }
}

export function clientIp(req: Request): string {
  const h = req.headers;
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

export function localeFromRequest(req: NextRequest): Locale {
  return pickLocale(req.cookies.get(LOCALE_COOKIE)?.value, req.headers.get("accept-language"));
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** CSRF defence in depth (on top of SameSite=Lax): state-changing requests must come from our own origin. */
export function originAllowed(req: NextRequest): boolean {
  const hosts = new Set<string>();
  for (const h of [req.headers.get("host"), req.headers.get("x-forwarded-host")]) if (h) hosts.add(h);
  if (process.env.APP_URL) {
    try { hosts.add(new URL(process.env.APP_URL).host); } catch { /* ignore */ }
  }
  const origin = req.headers.get("origin");
  if (origin) {
    try { return hosts.has(new URL(origin).host); } catch { return false; }
  }
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  // No Origin / Fetch-Metadata → non-browser client: only acceptable when no ambient credentials (cookie) are sent.
  return !req.cookies.has(SESSION_COOKIE);
}

export type Ctx = {
  req: NextRequest;
  params: Record<string, string>;
  user: SessionUser | null;
  locale: Locale;
  ip: string;
  t: TFn;
};
export type AuthCtx = Omit<Ctx, "user"> & { user: SessionUser };
type RouteCtx = { params: Promise<Record<string, string>> };
type Handler<C> = (c: C) => Promise<unknown> | unknown;
type Opts = { auth?: Role[] | true; csrf?: boolean };

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function run(req: NextRequest, rc: RouteCtx | undefined, opts: Opts, handler: Handler<never>): Promise<Response> {
  const locale = localeFromRequest(req);
  try {
    if (!SAFE_METHODS.has(req.method) && opts.csrf !== false && !originAllowed(req)) throw new ApiError(403, "csrf");
    const user = await getUserByToken(req.cookies.get(SESSION_COOKIE)?.value);
    if (opts.auth) {
      if (!user) throw new ApiError(401, "unauthorized");
      if (Array.isArray(opts.auth) && !opts.auth.includes(user.role)) throw new ApiError(403, "forbidden");
    }
    const overrides = (await loadOverrides())[locale];
    const ctx: Ctx = {
      req, params: rc?.params ? await rc.params : {}, user, locale, ip: clientIp(req), t: makeT(locale, overrides),
    };
    const out = await (handler as Handler<Ctx>)(ctx);
    if (out instanceof Response) return out;
    return json(out ?? { ok: true });
  } catch (e) {
    return errorResponse(e, locale);
  }
}

export function errorResponse(e: unknown, locale: Locale): Response {
  let status = 500, code = "server", fields: Record<string, string> | undefined;
  if (e instanceof ApiError) ({ status, code, fields } = e);
  else if (e instanceof ZodError) { status = 400; code = "validation"; fields = zodFields(e); }
  else if (e instanceof UploadError) { status = e.code === "file_size" ? 413 : 400; code = e.code; }
  else console.error("[api] unhandled error", e);
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (status === 429 && fields?.retryAfter) headers["Retry-After"] = fields.retryAfter;
  return NextResponse.json({ error: { code, message: translate(locale, `errors.${code}`), fields } }, { status, headers });
}

/** Public endpoint (user optional). */
export function publicRoute(handler: Handler<Ctx>, opts: { csrf?: boolean } = {}) {
  return (req: NextRequest, rc: RouteCtx) => run(req, rc, opts, handler as Handler<never>);
}
/** Authenticated endpoint. `roles` = allowed roles (omit/true = any authenticated user). Checked on every request. */
export function authRoute(roles: Role[] | true, handler: Handler<AuthCtx>) {
  return (req: NextRequest, rc: RouteCtx) => run(req, rc, { auth: roles }, handler as Handler<never>);
}

// Returns the schema OUTPUT type (z.infer): coercion fields (boolish/optStr/optInt) take
// unknown input but produce boolean/string|null/number|null. The previous ZodType<T>
// signature inferred the input type, typing those fields as unknown downstream.
export async function readJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 1_000_000) throw new ApiError(413, "too_large");
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new ApiError(400, "bad_request"); }
  return schema.parse(raw);
}

export async function readForm(req: Request): Promise<FormData> {
  try { return await req.formData(); } catch { throw new ApiError(400, "bad_request"); }
}

export const formString = (fd: FormData, k: string): string | null => {
  const v = fd.get(k);
  return typeof v === "string" ? v : null;
};
