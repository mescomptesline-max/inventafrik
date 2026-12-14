const encoder = new TextEncoder();
const SESSION_COOKIE = "ia_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;
// Cloudflare Workers WebCrypto rejects PBKDF2 counts above 100,000.
// Keep this value at the supported ceiling until a dedicated Argon2id/scrypt WASM implementation is adopted.
const PBKDF2_ITERATIONS = 100000;
const ALLOWED_ROLES = new Set(["inventor", "investor", "partner"]);

function b64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromB64url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}
export async function digest(value) {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${b64url(salt)}$${b64url(new Uint8Array(bits))}`;
}
export async function verifyPassword(password, stored) {
  try {
    let [algorithm, iterationsRaw, saltRaw, expectedRaw] = String(stored ?? "").split("$");
    let iterations = Number(iterationsRaw);
    let malformed = algorithm !== "pbkdf2-sha256" || !Number.isInteger(iterations) || iterations < 100000 || iterations > 100000 || !saltRaw || !expectedRaw;
    if (malformed) {
      // Keep the expensive derivation for unknown users to reduce account-enumeration timing leaks.
      algorithm = "pbkdf2-sha256"; iterations = PBKDF2_ITERATIONS;
      saltRaw = b64url(encoder.encode("inventafrik-dummy"));
      expectedRaw = b64url(new Uint8Array(32));
    }
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const actual = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromB64url(saltRaw), iterations }, key, 256));
    const expected = fromB64url(expectedRaw);
    if (actual.length !== expected.length) return false;
    let diff = malformed ? 1 : 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
    return diff === 0;
  } catch { return false; }
}
function cookieOptions(maxAge) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function setCookie(token, maxAge) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function readCookie(request) {
  const raw = request.headers.get("cookie") ?? "";
  const found = raw.split(";").map(v => v.trim()).find(v => v.startsWith(`${SESSION_COOKIE}=`));
  return found ? found.slice(SESSION_COOKIE.length + 1) : null;
}
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });
}
function validEmail(email) { return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }
export function validPassword(password) { return typeof password === "string" && password.length >= 12 && password.length <= 200 && /[A-Za-z]/.test(password) && /[0-9]/.test(password); }
function safeText(value, max) { return typeof value === "string" ? value.trim().slice(0, max) || null : null; }
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
export async function rateLimit(db, key, now) {
  const keyHash = await digest(key);
  const row = await db.prepare("SELECT attempts, window_started_at AS windowStartedAt, blocked_until AS blockedUntil FROM auth_rate_limits WHERE key_hash = ?").bind(keyHash).first();
  if (row?.blockedUntil && Date.parse(row.blockedUntil) > now) return false;
  if (!row || now - Date.parse(row.windowStartedAt) > 15 * 60 * 1000) {
    await db.prepare("INSERT INTO auth_rate_limits(key_hash, attempts, window_started_at, blocked_until) VALUES(?, 1, ?, NULL) ON CONFLICT(key_hash) DO UPDATE SET attempts=1, window_started_at=excluded.window_started_at, blocked_until=NULL").bind(keyHash, new Date(now).toISOString()).run();
    return true;
  }
  const attempts = Number(row.attempts) + 1;
  await db.prepare("UPDATE auth_rate_limits SET attempts = ?, blocked_until = ? WHERE key_hash = ?").bind(attempts, attempts >= 8 ? new Date(now + 15 * 60 * 1000).toISOString() : null, keyHash).run();
  return attempts <= 8;
}
export async function currentUser(request, env) {
  const token = readCookie(request);
  if (!token || token.length > 100) return null;
  const tokenHash = await digest(token);
  const row = await env.DB.prepare(`SELECT u.id, u.email, u.display_name AS name, u.account_status AS status,
      p.preferred_language AS locale, r.role, s.last_seen_at AS lastSeenAt
    FROM auth_sessions s JOIN users u ON u.id=s.user_id
    JOIN user_roles r ON r.user_id=u.id
    LEFT JOIN profiles p ON p.user_id=u.id
    WHERE s.id=? AND s.expires_at > ? AND u.account_status='active'
    ORDER BY CASE r.role WHEN 'admin' THEN 0 WHEN 'inventor' THEN 1 WHEN 'investor' THEN 2 ELSE 3 END LIMIT 1`)
    .bind(tokenHash, new Date().toISOString()).first();
  if (!row) return null;
  if (Date.now() - Date.parse(row.lastSeenAt) > 60 * 60 * 1000) {
    await env.DB.prepare("UPDATE auth_sessions SET last_seen_at=? WHERE id=?").bind(new Date().toISOString(), tokenHash).run();
  }
  return row;
}
async function handleRegister(request, env) {
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  let body; try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = safeText(body.name, 120);
  const role = body.role;
  const password = body.password;
  if (!validEmail(email) || !name || !ALLOWED_ROLES.has(role) || !validPassword(password)) return json({ error: "invalid_registration_data", requirements: { password: "12 caractères minimum, lettres et chiffres" } }, 400);
  const exists = await env.DB.prepare("SELECT id FROM users WHERE email_normalized=? LIMIT 1").bind(email).first();
  if (exists) return json({ error: "email_already_registered" }, 409);
  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  const countryCode = safeText(body.countryCode, 2)?.toUpperCase() ?? null;
  const city = safeText(body.city, 100);
  const organization = safeText(body.organization, 160);
  const biography = safeText(body.biography, 2000);
  const website = safeText(body.website, 255);
  const language = body.locale === "en" ? "en" : "fr";
  const statements = [
    env.DB.prepare("INSERT INTO users(id,email,email_normalized,password_hash,display_name,account_status) VALUES(?,?,?,?,?,'pending')").bind(id,email,email,passwordHash,name),
    env.DB.prepare("INSERT INTO user_roles(user_id,role) VALUES(?,?)").bind(id,role),
    env.DB.prepare("INSERT INTO profiles(user_id,country_code,city,organization_name,biography,website_url,preferred_language) VALUES(?,?,?,?,?,?,?)").bind(id,countryCode,city,organization,biography,website,language),
  ];
  if (role === "inventor") statements.push(env.DB.prepare("INSERT INTO inventor_profiles(user_id,professional_title,organization) VALUES(?,?,?)").bind(id,safeText(body.professionalTitle,120),organization));
  if (role === "investor") statements.push(env.DB.prepare("INSERT INTO investor_profiles(user_id,investor_type,preferred_sectors_json,preferred_regions_json,investment_min_usd_cents,investment_max_usd_cents) VALUES(?,?,?,?,?,?)").bind(id,safeText(body.investorType,80),JSON.stringify(Array.isArray(body.sectors)?body.sectors.slice(0,20).map(v=>String(v).slice(0,80)):[]),JSON.stringify(Array.isArray(body.regions)?body.regions.slice(0,20).map(v=>String(v).slice(0,80)):[]),Number.isSafeInteger(body.investmentMinUsdCents)&&body.investmentMinUsdCents>=0?body.investmentMinUsdCents:null,Number.isSafeInteger(body.investmentMaxUsdCents)&&body.investmentMaxUsdCents>=0?body.investmentMaxUsdCents:null));
  if (role === "partner") statements.push(env.DB.prepare("INSERT INTO partner_profiles(user_id,partner_type,services_json) VALUES(?,?,?)").bind(id,safeText(body.partnerType,80),JSON.stringify(Array.isArray(body.services)?body.services.slice(0,30).map(v=>String(v).slice(0,100)):[])));
  await env.DB.batch(statements);
  return json({ data: { id, email, name, role, status: "pending" }, message: "registration_received_pending_validation" }, 201);
}
async function handleLogin(request, env) {
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  let body; try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!validEmail(email) || password.length > 200) return json({ error: "invalid_credentials" }, 400);
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const allowed = await rateLimit(env.DB, `login:${ip}:${email}`, Date.now());
  if (!allowed) return json({ error: "too_many_attempts" }, 429, { "retry-after": "900" });
  const user = await env.DB.prepare("SELECT id,email,password_hash AS passwordHash,display_name AS name,account_status AS status FROM users WHERE email_normalized=? LIMIT 1").bind(email).first();
  const valid = await verifyPassword(password, user?.passwordHash);
  if (!user || !valid) return json({ error: "invalid_credentials" }, 401);
  if (user.status !== "active") return json({ error: "account_pending_or_suspended", status: user.status }, 403);
  const role = await env.DB.prepare("SELECT role FROM user_roles WHERE user_id=? ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'inventor' THEN 1 WHEN 'investor' THEN 2 ELSE 3 END LIMIT 1").bind(user.id).first();
  if (!role) return json({ error: "account_role_missing" }, 403);
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = b64url(tokenBytes);
  const tokenHash = await digest(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  const ipHash = await digest(ip);
  await env.DB.prepare("INSERT INTO auth_sessions(id,user_id,expires_at,ip_hash,user_agent) VALUES(?,?,?,?,?)").bind(tokenHash,user.id,expiresAt,ipHash,(request.headers.get("user-agent")??"").slice(0,300)).run();
  await env.DB.prepare("UPDATE users SET last_login_at=?,updated_at=? WHERE id=?").bind(new Date().toISOString(),new Date().toISOString(),user.id).run();
  return json({ data: { id:user.id,email:user.email,name:user.name,role:role.role,status:user.status } },200,{"set-cookie":setCookie(token,SESSION_TTL_SECONDS)});
}
async function handleLogout(request, env) {
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" },403,{"set-cookie":cookieOptions(0)});
  const token=readCookie(request); if(token) await env.DB.prepare("DELETE FROM auth_sessions WHERE id=?").bind(await digest(token)).run();
  return json({ data:{ loggedOut:true } },200,{"set-cookie":cookieOptions(0)});
}
async function handleMe(request, env) {
  const user=await currentUser(request,env); if(!user) return json({error:"unauthorized"},401);
  const roles=await env.DB.prepare("SELECT role FROM user_roles WHERE user_id=? ORDER BY role").bind(user.id).all();
  return json({data:{...user,roles:roles.results?.map(r=>r.role)??[]}});
}
async function handleProfile(request, env) {
  const user=await currentUser(request,env); if(!user) return json({error:"unauthorized"},401);
  if(request.method==="GET") {
    const row=await env.DB.prepare(`SELECT u.id,u.email,u.display_name AS name,p.country_code AS countryCode,p.city,p.organization_name AS organization,
      p.biography,p.website_url AS website,p.avatar_object_key AS avatarKey,p.preferred_language AS locale,
      ip.professional_title AS professionalTitle,ip.years_experience AS yearsExperience,
      iv.investor_type AS investorType,iv.preferred_sectors_json AS sectors,iv.preferred_regions_json AS regions,
      iv.investment_min_usd_cents AS investmentMinUsdCents,iv.investment_max_usd_cents AS investmentMaxUsdCents,
      pp.partner_type AS partnerType,pp.services_json AS services
      FROM users u JOIN profiles p ON p.user_id=u.id LEFT JOIN inventor_profiles ip ON ip.user_id=u.id
      LEFT JOIN investor_profiles iv ON iv.user_id=u.id LEFT JOIN partner_profiles pp ON pp.user_id=u.id WHERE u.id=?`).bind(user.id).first();
    if(!row) return json({error:"profile_not_found"},404);
    for(const field of ["sectors","regions","services"]) if(row[field]) { try{row[field]=JSON.parse(row[field]);}catch{row[field]=[];} }
    return json({data:row});
  }
  if(request.method!=="PATCH") return json({error:"method_not_allowed"},405,{allow:"GET, PATCH"});
  if(!sameOrigin(request)) return json({error:"origin_not_allowed"},403);
  let body;try{body=await request.json();}catch{return json({error:"invalid_json"},400);}
  const name=safeText(body.name,120); if(!name) return json({error:"name_required"},400);
  const country=safeText(body.countryCode,2)?.toUpperCase()??null; if(country && !/^[A-Z]{2}$/.test(country)) return json({error:"invalid_country_code"},400);
  const language=body.locale==="en"?"en":"fr";
  const now=new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET display_name=?,updated_at=? WHERE id=?").bind(name,now,user.id),
    env.DB.prepare("UPDATE profiles SET country_code=?,city=?,organization_name=?,biography=?,website_url=?,preferred_language=?,updated_at=? WHERE user_id=?").bind(country,safeText(body.city,100),safeText(body.organization,160),safeText(body.biography,2000),safeText(body.website,255),language,now,user.id),
    env.DB.prepare("UPDATE inventor_profiles SET professional_title=?,years_experience=? WHERE user_id=?").bind(safeText(body.professionalTitle,120),Number.isInteger(body.yearsExperience)&&body.yearsExperience>=0&&body.yearsExperience<=80?body.yearsExperience:null,user.id),
    env.DB.prepare("UPDATE investor_profiles SET investor_type=?,preferred_sectors_json=?,preferred_regions_json=?,investment_min_usd_cents=?,investment_max_usd_cents=? WHERE user_id=?").bind(safeText(body.investorType,80),JSON.stringify(Array.isArray(body.sectors)?body.sectors.slice(0,20).map(v=>String(v).slice(0,80)):[]),JSON.stringify(Array.isArray(body.regions)?body.regions.slice(0,20).map(v=>String(v).slice(0,80)):[]),Number.isSafeInteger(body.investmentMinUsdCents)&&body.investmentMinUsdCents>=0?body.investmentMinUsdCents:null,Number.isSafeInteger(body.investmentMaxUsdCents)&&body.investmentMaxUsdCents>=0?body.investmentMaxUsdCents:null,user.id),
    env.DB.prepare("UPDATE partner_profiles SET partner_type=?,services_json=? WHERE user_id=?").bind(safeText(body.partnerType,80),JSON.stringify(Array.isArray(body.services)?body.services.slice(0,30).map(v=>String(v).slice(0,100)):[]),user.id),
  ]);
  return json({data:{updated:true}});
}
async function handleBootstrapAdmin(request, env) {
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const configured = typeof env.INVENTAFRIK_BOOTSTRAP_SECRET === "string" ? env.INVENTAFRIK_BOOTSTRAP_SECRET : "";
  const supplied = request.headers.get("x-inventafrik-bootstrap-secret") ?? "";
  if (configured.length < 32 || supplied.length !== configured.length) return json({ error: "bootstrap_unavailable" }, 404);
  const a = encoder.encode(configured), b = encoder.encode(supplied);
  let mismatch = 0; for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  if (mismatch !== 0) return json({ error: "bootstrap_unavailable" }, 404);
  const existing = await env.DB.prepare("SELECT 1 AS found FROM user_roles WHERE role='admin' LIMIT 1").first();
  if (existing) return json({ error: "bootstrap_already_completed" }, 409);
  let body; try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = safeText(body.name, 120);
  const password = body.password;
  if (!validEmail(email) || !name || !validPassword(password)) return json({ error: "invalid_admin_data", requirements: { password: "12 caractères minimum, lettres et chiffres" } }, 400);
  const duplicate = await env.DB.prepare("SELECT id FROM users WHERE email_normalized=? LIMIT 1").bind(email).first();
  if (duplicate) return json({ error: "email_already_registered" }, 409);
  const id = crypto.randomUUID(), now = new Date().toISOString(), passwordHash = await hashPassword(password);
  const created = await env.DB.batch([
    env.DB.prepare("INSERT INTO users(id,email,email_normalized,password_hash,display_name,account_status,created_at,updated_at) SELECT ?,?,?,?,?, 'active',?,? WHERE NOT EXISTS (SELECT 1 FROM user_roles WHERE role='admin')").bind(id,email,email,passwordHash,name,now,now),
    env.DB.prepare("INSERT INTO user_roles(user_id,role) SELECT ?,'admin' WHERE EXISTS (SELECT 1 FROM users WHERE id=?)").bind(id,id),
    env.DB.prepare("INSERT INTO profiles(user_id,preferred_language,created_at,updated_at) SELECT ?,'fr',?,? WHERE EXISTS (SELECT 1 FROM user_roles WHERE user_id=? AND role='admin')").bind(id,now,now,id),
  ]);
  if (!created?.[0]?.meta?.changes) return json({ error: "bootstrap_already_completed" }, 409);
  return json({ data: { id, email, name, role: "admin", status: "active" }, message: "first_admin_created" }, 201);
}

async function handleChangePassword(request, env) {
  if (!sameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await currentUser(request, env);
  if (!user) return json({ error: "unauthorized" }, 401);
  let body; try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = body.newPassword;
  if (!validPassword(newPassword)) return json({ error: "invalid_password", requirements: { password: "12 caractères minimum, lettres et chiffres" } }, 400);
  if (newPassword === currentPassword) return json({ error: "password_unchanged" }, 400);
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const allowed = await rateLimit(env.DB, `password:${user.id}:${ip}`, Date.now());
  if (!allowed) return json({ error: "too_many_attempts" }, 429, { "retry-after": "900" });
  const row = await env.DB.prepare("SELECT password_hash AS passwordHash FROM users WHERE id=? LIMIT 1").bind(user.id).first();
  const valid = await verifyPassword(currentPassword, row?.passwordHash);
  if (!valid) return json({ error: "current_password_invalid" }, 401);
  const passwordHash = await hashPassword(newPassword);
  const now = new Date().toISOString();
  const currentTokenHash = await digest(readCookie(request));
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET password_hash=?,updated_at=? WHERE id=?").bind(passwordHash, now, user.id),
    // Revoke every other session; the current session stays valid.
    env.DB.prepare("DELETE FROM auth_sessions WHERE user_id=? AND id<>?").bind(user.id, currentTokenHash),
  ]);
  return json({ data: { passwordChanged: true, otherSessionsRevoked: true } });
}

export async function routeAuth(request, env, pathname) {
  if(pathname==="/api/v1/auth/bootstrap-admin" && request.method==="POST") return handleBootstrapAdmin(request,env);
  if(pathname==="/api/v1/auth/register" && request.method==="POST") return handleRegister(request,env);
  if(pathname==="/api/v1/auth/login" && request.method==="POST") return handleLogin(request,env);
  if(pathname==="/api/v1/auth/logout" && request.method==="POST") return handleLogout(request,env);
  if(pathname==="/api/v1/auth/password" && request.method==="POST") return handleChangePassword(request,env);
  if(pathname==="/api/v1/auth/me" && request.method==="GET") return handleMe(request,env);
  if(pathname==="/api/v1/profile" && ["GET","PATCH"].includes(request.method)) return handleProfile(request,env);
  if(["/api/v1/auth/bootstrap-admin","/api/v1/auth/register","/api/v1/auth/login","/api/v1/auth/logout","/api/v1/auth/password","/api/v1/auth/me","/api/v1/profile"].includes(pathname)) return json({error:"method_not_allowed"},405,{allow:pathname.endsWith("/profile")?"GET, PATCH":"POST or GET as documented"});
  return null;
}
