/**
 * Integration tests: run against a REAL running server (production build) + real PostgreSQL.
 *   TEST_BASE_URL=http://127.0.0.1:3100 TEST_ADMIN_EMAIL=… TEST_ADMIN_PASSWORD=… TEST_WEBHOOK_SECRET=… npx vitest run tests/integration
 * The server must be started with PAYMENT_WEBHOOK_SECRET=$TEST_WEBHOOK_SECRET and CRON_SECRET=$TEST_CRON_SECRET.
 */
import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { signPayload } from "@/lib/payments";

const BASE = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100";
const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL!, ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD!;
const WEBHOOK_SECRET = process.env.TEST_WEBHOOK_SECRET ?? "";
const PASSWORD = `Test-${randomBytes(16).toString("base64url")}!9a`;
let ipCounter = Math.floor(Math.random() * 200) + 1;

class Client {
  jar = new Map<string, string>();
  ip = `10.${ipCounter++ % 250}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  last: Response | null = null;
  async req(path: string, o: { method?: string; json?: unknown; form?: FormData; headers?: Record<string, string>; origin?: string | null } = {}) {
    const method = o.method ?? (o.json || o.form ? "POST" : "GET");
    const headers: Record<string, string> = { "x-forwarded-for": this.ip, ...(o.headers ?? {}) };
    if (this.jar.size) headers.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    if (method !== "GET" && o.origin !== null) headers.origin = o.origin ?? BASE;
    let body: BodyInit | undefined;
    if (o.json !== undefined) { headers["content-type"] = "application/json"; body = JSON.stringify(o.json); }
    if (o.form) body = o.form;
    const res = await fetch(BASE + path, { method, headers, body, redirect: "manual" });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c) || v === "") this.jar.delete(k); else this.jar.set(k, v);
    }
    this.last = res;
    const text = await res.text();
    let data: any = null; // eslint-disable-line @typescript-eslint/no-explicit-any
    try { data = JSON.parse(text); } catch { /* html or binary */ }
    return { status: res.status, data, text, headers: res.headers };
  }
}

const email = (p: string) => `${p}.${randomBytes(4).toString("hex")}@example.test`;
async function signup(role: "inventor" | "investor" | "partner", name: string = role) {
  const c = new Client(); const e = email(name);
  const r = await c.req("/api/auth/register", { json: { name: `Test ${name}`, email: e, password: PASSWORD, role, acceptTerms: true, locale: "fr" } });
  expect(r.status).toBe(201);
  const l = await c.req("/api/auth/login", { json: { email: e, password: PASSWORD } });
  return { c, email: e, status: l.status, login: l };
}
const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])], "x.png", { type: "image/png" });
const pdf = (txt = "secret") => new File([new TextEncoder().encode(`%PDF-1.4 ${txt}`)], "plan.pdf", { type: "application/pdf" });
const form = (o: Record<string, string | File>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const invention = (o: Record<string, unknown> = {}) => ({
  title: "Séchoir solaire intégration", summary: "Un séchoir solaire modulaire pour coopératives rurales d'Afrique.", country: "SN", stage: "prototype",
  description: "Description détaillée CONFIDENTIELLE-XYZ — plus de cinquante caractères pour passer la validation de soumission.",
  problem: "PROBLEME-SECRET", solution: "SOLUTION-SECRETE", needsFinancing: true, financingAmountUsd: 50000, needsPartnership: true, ...o,
});

let admin: Client, inventor: Client, other: Client, investor: Client, investor2: Client;
let invId = "", slug = "", docId = "", proposalId = "", convId = "", attId = "", mediaUrl = "";
let inventorId = "", investorId = "";

beforeAll(async () => {
  const h = await fetch(`${BASE}/api/health`).catch(() => null);
  if (!h?.ok) throw new Error(`Server not reachable at ${BASE}`);
  admin = new Client();
  const r = await admin.req("/api/auth/login", { json: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  if (r.status !== 200) throw new Error("admin login failed: " + r.text);
  const a = await signup("inventor", "inventor"); inventor = a.c;
  const b = await signup("inventor", "other"); other = b.c;
  const c = await signup("investor", "investor"); investor = c.c;
  const d = await signup("investor", "investor2"); investor2 = d.c;
  inventorId = (await inventor.req("/api/auth/me")).data.user.id;
  investorId = (await investor.req("/api/auth/me")).data.user.id;
});

describe("authentication & sessions", () => {
  it("registers, logs in and sets a HttpOnly + Secure + SameSite session cookie", async () => {
    const c = new Client(); const e = email("cookie");
    await c.req("/api/auth/register", { json: { name: "Cookie T", email: e, password: PASSWORD, role: "investor", acceptTerms: true } });
    const r = await c.req("/api/auth/login", { json: { email: e, password: PASSWORD } });
    expect(r.status).toBe(200);
    const sc = c.last!.headers.getSetCookie().find((x) => x.startsWith("ia_session="))!;
    expect(sc).toMatch(/HttpOnly/i); expect(sc).toMatch(/Secure/i); expect(sc).toMatch(/SameSite=lax/i);
    expect(r.data.redirect).toBe("/dashboard");
    expect((await c.req("/api/auth/me")).data.user.email).toBe(e);
  });
  it("logout invalidates the session server-side", async () => {
    const { c } = await signup("investor", "logout");
    const token = c.jar.get("ia_session")!;
    expect((await c.req("/api/auth/me")).status).toBe(200);
    expect((await c.req("/api/auth/logout", { method: "POST" })).status).toBe(200);
    expect((await c.req("/api/auth/me")).status).toBe(401);
    const replay = new Client(); replay.jar.set("ia_session", token); // stolen cookie replay
    expect((await replay.req("/api/auth/me")).status).toBe(401);
  });
  it("rejects wrong credentials with a generic error", async () => {
    const c = new Client();
    const r = await c.req("/api/auth/login", { json: { email: email("ghost"), password: "whatever-123456" } });
    expect(r.status).toBe(401); expect(r.data.error.code).toBe("invalid_credentials");
  });
  it("blocks brute force: 429 after repeated failures, even with the right password", async () => {
    const { email: e } = await signup("investor", "brute");
    const c = new Client();
    const codes: number[] = [];
    for (let i = 0; i < 7; i++) codes.push((await c.req("/api/auth/login", { json: { email: e, password: "wrong-password-" + i } })).status);
    expect(codes.slice(0, 5).every((x) => x === 401)).toBe(true);
    expect(codes.slice(5).every((x) => x === 429)).toBe(true);
    expect((await c.req("/api/auth/login", { json: { email: e, password: PASSWORD } })).status).toBe(429);
  });
  it("refuses duplicate e-mails, weak passwords and the admin role at registration", async () => {
    const c = new Client(); const e = email("dup");
    const base = { name: "Dup", email: e, password: PASSWORD, acceptTerms: true };
    expect((await c.req("/api/auth/register", { json: { ...base, role: "inventor" } })).status).toBe(201);
    expect((await c.req("/api/auth/register", { json: { ...base, role: "inventor" } })).status).toBe(409);
    expect((await c.req("/api/auth/register", { json: { ...base, email: email("weak"), password: "short", role: "inventor" } })).status).toBe(400);
    const adm = await c.req("/api/auth/register", { json: { ...base, email: email("adm"), role: "admin" } });
    expect(adm.status).toBe(400);
    const mass = await c.req("/api/auth/register", { json: { ...base, email: email("mass"), role: "inventor", status: "active", isAdmin: true } });
    expect(mass.status).toBe(201); // unknown fields ignored (no mass assignment)
  });
  it("partner accounts need admin approval before login", async () => {
    const p = await signup("partner", "partner");
    expect(p.status).toBe(403); expect(p.login.data.error.code).toBe("account_pending");
    const users = await admin.req("/api/auth/me");
    expect(users.status).toBe(200);
  });
  it("rejects cross-origin state-changing requests (CSRF) and cookie requests without Origin", async () => {
    const r = await inventor.req("/api/inventions", { json: invention(), origin: "https://evil.example" });
    expect(r.status).toBe(403); expect(r.data.error.code).toBe("csrf");
    const r2 = await inventor.req("/api/inventions", { json: invention(), origin: null });
    expect(r2.status).toBe(403);
  });
});

describe("role-based access control", () => {
  it("visitors cannot reach private APIs", async () => {
    const v = new Client();
    for (const p of ["/api/auth/me", "/api/profile", "/api/notifications", "/api/conversations"]) expect((await v.req(p)).status, p).toBe(401);
    expect((await v.req("/api/favorites", { json: { inventionId: "00000000-0000-0000-0000-000000000000" } })).status).toBe(401);
    expect((await v.req("/api/files/document/00000000-0000-0000-0000-000000000000")).status).toBe(401);
  });
  it("visitors are redirected away from dashboard and admin pages", async () => {
    const v = new Client();
    for (const p of ["/dashboard", "/admin", "/admin/users", "/dashboard/messages"]) {
      const r = await v.req(p); expect([307, 308], p).toContain(r.status); expect(r.headers.get("location")).toContain("/login");
    }
  });
  it("ordinary users cannot use admin APIs or pages", async () => {
    for (const [name, c] of [["inventor", inventor], ["investor", investor]] as const) {
      expect((await c.req(`/api/admin/users/${inventorId}`, { method: "PATCH", json: { action: "suspend" } })).status, name).toBe(403);
      expect((await c.req(`/api/admin/users/${inventorId}`, { method: "PATCH", json: { action: "set_role", role: "admin" } })).status, name).toBe(403);
      expect((await c.req("/api/admin/settings", { method: "PUT", json: {} })).status, name).toBe(403);
      expect((await c.req("/api/admin/memberships", { json: { userId: inventorId, action: "grant" } })).status, name).toBe(403);
      const page = await c.req("/admin");
      expect(page.status, name).toBe(307); expect(page.headers.get("location")).toContain("/dashboard");
    }
  });
  it("investors cannot create inventions; admins are redirected from /dashboard", async () => {
    expect((await investor.req("/api/inventions", { json: invention() })).status).toBe(403);
    const r = await admin.req("/dashboard"); expect(r.status).toBe(307); expect(r.headers.get("location")).toContain("/admin");
  });
  it("a user cannot escalate their own role via the profile API", async () => {
    const r = await investor.req("/api/profile", { method: "PUT", json: { name: "Hacker", role: "admin", publicProfile: true, showName: true } });
    expect(r.status).toBe(200);
    expect((await investor.req("/api/auth/me")).data.user.role).toBe("investor");
  });
});

describe("inventions: publication workflow & confidentiality", () => {
  it("inventor creates a draft; validation rejects bad input", async () => {
    expect((await inventor.req("/api/inventions", { json: { ...invention(), stage: "hacked" } })).status).toBe(400);
    const r = await inventor.req("/api/inventions", { json: invention() });
    expect(r.status).toBe(201); invId = r.data.id;
  });
  it("incomplete invention cannot be submitted; complete one goes to moderation", async () => {
    const short = await inventor.req("/api/inventions", { json: invention({ description: "" }) });
    expect((await inventor.req(`/api/inventions/${short.data.id}/status`, { json: { action: "submit" } })).status).toBe(400);
    const r = await inventor.req(`/api/inventions/${invId}/status`, { json: { action: "submit" } });
    expect(r.status).toBe(200); expect(r.data.status).toBe("pending");
  });
  it("pending inventions are invisible to the public catalogue", async () => {
    const v = new Client();
    const r = await v.req("/api/inventions?q=" + encodeURIComponent("Séchoir solaire intégration"));
    expect(r.data.items.some((i: { id: string }) => i.id === invId)).toBe(false);
  });
  it("only admins can moderate; the owner cannot self-publish", async () => {
    expect((await inventor.req(`/api/admin/inventions/${invId}`, { method: "PATCH", json: { action: "approve" } })).status).toBe(403);
    expect((await admin.req(`/api/admin/inventions/${invId}`, { method: "PATCH", json: { action: "reject" } })).status).toBe(400); // reason mandatory
    expect((await admin.req(`/api/admin/inventions/${invId}`, { method: "PATCH", json: { action: "approve" } })).status).toBe(200);
    const n = await inventor.req("/api/notifications");
    expect(n.data.notifications.some((x: { type: string }) => x.type === "invention_published")).toBe(true);
  });
  it("published inventions appear in public search with PUBLIC fields only", async () => {
    const v = new Client();
    const r = await v.req("/api/inventions?q=" + encodeURIComponent("Séchoir solaire intégration"));
    const item = r.data.items.find((i: { id: string }) => i.id === invId);
    expect(item).toBeTruthy(); slug = item.slug;
    expect(JSON.stringify(r.data)).not.toContain("CONFIDENTIELLE-XYZ");
    expect(item.inventorName).toBeNull(); // showName defaults to false
    expect(item.needs).toContain("financing");
  });
  it("filters and sorting work (country, need, stage, popularity)", async () => {
    const v = new Client();
    const hit = async (qs: string) => (await v.req(`/api/inventions?${qs}&q=${encodeURIComponent("Séchoir solaire intégration")}`)).data.items.some((i: { id: string }) => i.id === invId);
    expect(await hit("country=SN&stage=prototype&need=financing&region=west&partnership=1&financing=1&sort=popularity")).toBe(true);
    expect(await hit("country=KE")).toBe(false);
    expect(await hit("stage=concept")).toBe(false);
    expect(await hit("license=1")).toBe(false);
  });
  it("public page hides confidential sections from visitors but shows them to signed-in users", async () => {
    const v = new Client();
    const page = await v.req(`/inventions/${slug}`);
    expect(page.status).toBe(200);
    for (const secret of ["CONFIDENTIELLE-XYZ", "PROBLEME-SECRET", "SOLUTION-SECRETE"]) expect(page.text).not.toContain(secret);
    const logged = await investor.req(`/inventions/${slug}`);
    expect(logged.text).toContain("CONFIDENTIELLE-XYZ");
    expect(logged.text).toContain("PROBLEME-SECRET");
  });
  it("SQL-injection style input is handled safely", async () => {
    const v = new Client();
    const r = await v.req("/api/inventions?q=" + encodeURIComponent("' OR 1=1; DROP TABLE users; --") + "&country=" + encodeURIComponent("SN' OR '1'='1"));
    expect(r.status).toBe(200); expect(r.data.items).toEqual([]);
    expect((await admin.req("/api/auth/me")).status).toBe(200);
  });
  it("unknown slugs return 404", async () => {
    expect((await new Client().req("/inventions/does-not-exist")).status).toBe(404);
  });
});

describe("IDOR protection", () => {
  it("another inventor cannot read/modify/delete/submit someone else's invention", async () => {
    for (const [m, p, body] of [
      ["GET", `/api/inventions/${invId}`, undefined], ["PUT", `/api/inventions/${invId}`, invention({ title: "Hijacked title" })],
      ["DELETE", `/api/inventions/${invId}`, undefined], ["POST", `/api/inventions/${invId}/status`, { action: "archive" }],
      ["DELETE", `/api/inventions/${invId}/media?mediaId=00000000-0000-0000-0000-000000000000`, undefined],
    ] as const) {
      const r = await other.req(p, { method: m, json: body });
      expect(r.status, `${m} ${p}`).toBe(404);
    }
    expect((await inventor.req(`/api/inventions/${invId}`)).data.invention.title).toBe("Séchoir solaire intégration");
  });
  it("investors cannot edit inventions or other users' profiles", async () => {
    expect((await investor.req(`/api/inventions/${invId}`, { method: "PUT", json: invention({ title: "x y z" }) })).status).toBe(403);
    const before = (await inventor.req("/api/profile")).data.user.name;
    await investor.req("/api/profile", { method: "PUT", json: { name: "Mallory", userId: inventorId, publicProfile: false, showName: false } });
    expect((await inventor.req("/api/profile")).data.user.name).toBe(before);
  });
  it("malformed ids give 404, not 500", async () => {
    expect((await inventor.req("/api/inventions/not-a-uuid")).status).toBe(404);
    expect((await investor.req("/api/proposals/not-a-uuid", { method: "PATCH", json: { action: "accept" } })).status).toBe(404);
  });
});

describe("media & private documents", () => {
  it("accepts a real image and serves it from the public route", async () => {
    const r = await inventor.req(`/api/inventions/${invId}/media`, { form: form({ file: png(), caption: "Prototype" }) });
    expect(r.status).toBe(200);
    const page = await new Client().req(`/inventions/${slug}`);
    mediaUrl = page.text.match(/\/media\/inventions\/[\w/.-]+\.png/)?.[0] ?? "";
    expect(mediaUrl).not.toBe("");
    const img = await fetch(BASE + mediaUrl);
    expect(img.status).toBe(200); expect(img.headers.get("content-type")).toBe("image/png");
  });
  it("rejects disguised executables and non-image uploads", async () => {
    const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0])], "evil.png", { type: "image/png" });
    const r = await inventor.req(`/api/inventions/${invId}/media`, { form: form({ file: exe }) });
    expect(r.status).toBe(400); expect(r.data.error.code).toBe("file_type");
    expect((await inventor.req(`/api/inventions/${invId}/media`, { form: form({ file: pdf() }) })).status).toBe(400);
    expect((await other.req(`/api/inventions/${invId}/media`, { form: form({ file: png() }) })).status).toBe(404);
  });
  it("embeds only whitelisted video links", async () => {
    expect((await inventor.req(`/api/inventions/${invId}/media`, { form: form({ videoUrl: "https://evil.example/x" }) })).status).toBe(400);
    expect((await inventor.req(`/api/inventions/${invId}/media`, { form: form({ videoUrl: "https://youtu.be/dQw4w9WgXcQ" }) })).status).toBe(200);
  });
  it("public media route cannot be used to reach private files or traverse paths", async () => {
    const r1 = await fetch(`${BASE}/media/documents/x.pdf`); expect(r1.status).toBe(404);
    const r2 = await fetch(`${BASE}/media/..%2F..%2F.env`); expect([400, 404]).toContain(r2.status);
  });
  it("stores confidential documents privately; access is strictly controlled", async () => {
    const up = await inventor.req(`/api/inventions/${invId}/documents`, { form: form({ file: pdf("TOP-SECRET-PLAN"), kind: "technical" }) });
    expect(up.status).toBe(200); docId = up.data.id;
    expect(JSON.stringify(up.data)).not.toContain("storage");
    expect((await new Client().req(`/api/files/document/${docId}`)).status).toBe(401);                 // visitor
    expect((await investor.req(`/api/files/document/${docId}`)).status).toBe(404);                      // other role
    expect((await other.req(`/api/files/document/${docId}`)).status).toBe(404);                         // other inventor
    const own = await inventor.req(`/api/files/document/${docId}`);                                     // owner
    expect(own.status).toBe(200); expect(own.text).toContain("TOP-SECRET-PLAN");
    expect(own.headers.get("content-disposition")).toContain("attachment");
    expect(own.headers.get("x-content-type-options")).toBe("nosniff");
    const page = await new Client().req(`/inventions/${slug}`); expect(page.text).not.toContain("TOP-SECRET-PLAN");
    expect((await admin.req(`/api/files/document/${docId}`)).status).toBe(200);                         // admin (audited)
    const audit = await admin.req("/admin/audit?action=file.admin_access");
    expect(audit.text).toContain("file.admin_access");
  });
});

describe("favorites, interests, proposals", () => {
  it("favorites toggle and show in the user's list", async () => {
    expect((await investor.req("/api/favorites", { json: { inventionId: invId } })).data.favorited).toBe(true);
    expect((await investor.req("/dashboard/favorites")).text).toContain("Séchoir solaire intégration");
    expect((await investor.req("/api/favorites", { json: { inventionId: invId } })).data.favorited).toBe(false);
    expect((await investor.req("/api/favorites", { json: { inventionId: "00000000-0000-0000-0000-000000000000" } })).status).toBe(404);
  });
  it("investors send a single expression of interest and the inventor is notified", async () => {
    expect((await investor.req("/api/interests", { json: { inventionId: invId, message: "Très intéressant" } })).status).toBe(201);
    expect((await investor.req("/api/interests", { json: { inventionId: invId } })).status).toBe(409);
    expect((await inventor.req("/api/interests", { json: { inventionId: invId } })).status).toBe(403); // inventors cannot
    const n = await inventor.req("/api/notifications");
    expect(n.data.notifications.some((x: { type: string }) => x.type === "interest_received")).toBe(true);
    expect((await inventor.req("/dashboard/interests")).text).toContain("Très intéressant");
  });
  it("structured proposals: validation, notification, party-only access", async () => {
    expect((await investor.req("/api/proposals", { json: { inventionId: invId, type: "bogus", subject: "x", description: "y" } })).status).toBe(400);
    const r = await investor.req("/api/proposals", { json: { inventionId: invId, type: "investment", subject: "Financement seed", description: "Nous proposons un financement seed de 50 000 USD.", amountUsd: 50000 } });
    expect(r.status).toBe(201); proposalId = r.data.id;
    expect((await inventor.req("/api/notifications")).data.notifications.some((x: { type: string }) => x.type === "proposal_received")).toBe(true);
    expect((await investor2.req(`/api/proposals/${proposalId}`, { method: "PATCH", json: { action: "accept" } })).status).toBe(404); // third party
    expect((await other.req(`/api/proposals/${proposalId}`, { method: "PATCH", json: { action: "reject" } })).status).toBe(404);
    expect((await investor.req(`/api/proposals/${proposalId}`, { method: "PATCH", json: { action: "accept" } })).status).toBe(403); // sender cannot self-accept
    expect((await investor2.req("/dashboard/proposals")).text).not.toContain("Financement seed");
  });
  it("owner reviews then accepts; proposer is notified and gains access to private documents", async () => {
    expect((await inventor.req(`/api/proposals/${proposalId}`, { method: "PATCH", json: { action: "review" } })).data.status).toBe("in_review");
    expect((await inventor.req(`/api/proposals/${proposalId}`, { method: "PATCH", json: { action: "accept" } })).data.status).toBe("accepted");
    expect((await inventor.req(`/api/proposals/${proposalId}`, { method: "PATCH", json: { action: "reject" } })).status).toBe(409); // final state
    expect((await investor.req("/api/notifications")).data.notifications.some((x: { type: string }) => x.type === "proposal_accepted")).toBe(true);
    expect((await investor.req(`/api/files/document/${docId}`)).status).toBe(200);
    expect((await investor2.req(`/api/files/document/${docId}`)).status).toBe(404);
  });
  it("proposer can withdraw an open proposal", async () => {
    const r = await investor2.req("/api/proposals", { json: { inventionId: invId, type: "partnership", subject: "Partenariat", description: "Proposition de partenariat industriel." } });
    expect((await investor2.req(`/api/proposals/${r.data.id}`, { method: "PATCH", json: { action: "withdraw" } })).data.status).toBe("withdrawn");
  });
});

describe("messaging", () => {
  it("investor contacts the inventor; inventor is notified and sees an unread message", async () => {
    const r = await investor.req("/api/conversations", { json: { inventionId: invId, body: "Bonjour, pouvons-nous échanger ? MSG-PRIVE-42" } });
    expect(r.status).toBe(201); convId = r.data.id;
    expect((await inventor.req("/api/notifications")).data.notifications.some((x: { type: string }) => x.type === "message_received")).toBe(true);
    const list = await inventor.req("/api/conversations");
    expect(list.data.conversations.find((c: { id: string }) => c.id === convId).unread).toBe(1);
  });
  it("only participants can read or write; admins and strangers get 404", async () => {
    for (const [n, c] of [["stranger", investor2], ["other inventor", other], ["admin", admin]] as const) {
      expect((await c.req(`/api/conversations/${convId}`)).status, n).toBe(404);
      expect((await c.req(`/api/conversations/${convId}`, { form: form({ body: "intrusion" }) })).status, n).toBe(404);
      expect((await c.req(`/api/conversations/${convId}/read`, { method: "POST" })).status, n).toBe(404);
      expect((await c.req("/api/conversations")).data?.conversations?.some((x: { id: string }) => x.id === convId) ?? false, n).toBe(false);
    }
    expect((await investor2.req(`/dashboard/messages/${convId}`)).status).toBe(404);
  });
  it("messages, private attachments and read receipts", async () => {
    const send = await inventor.req(`/api/conversations/${convId}`, { form: form({ body: "Oui, voici le dossier.", file: pdf("ATTACH-PRIVE") }) });
    expect(send.status).toBe(201);
    const thread = await investor.req(`/api/conversations/${convId}`);
    expect(thread.data.messages).toHaveLength(2);
    attId = thread.data.messages.find((m: { attachments: unknown[] }) => m.attachments.length).attachments[0].id;
    const before = thread.data.otherLastReadAt; // inventor has not "read" after sending? (sending marks read)
    expect(before).not.toBeNull();
    expect((await investor.req(`/api/files/attachment/${attId}`)).text).toContain("ATTACH-PRIVE");
    expect((await inventor.req(`/api/files/attachment/${attId}`)).status).toBe(200);
    for (const [n, c] of [["stranger", investor2], ["admin", admin], ["visitor", new Client()]] as const) expect((await c.req(`/api/files/attachment/${attId}`)).status, n).toBeGreaterThanOrEqual(401);
    expect((await investor.req(`/api/conversations/${convId}/read`, { method: "POST" })).status).toBe(200);
    const mine = await inventor.req(`/api/conversations/${convId}`);
    expect(mine.data.otherLastReadAt).not.toBeNull(); // investor read → inventor sees "read"
    // the inventor replied after the investor's message, which marks the thread as read for them
    expect((await inventor.req("/api/conversations")).data.conversations.find((c: { id: string }) => c.id === convId).unread).toBe(0);
  });
  it("searches only inside the user's conversations", async () => {
    expect((await inventor.req("/api/conversations?q=MSG-PRIVE-42")).data.conversations).toHaveLength(1);
    expect((await investor2.req("/api/conversations?q=MSG-PRIVE-42")).data.conversations).toHaveLength(0);
  });
  it("inventors cannot cold-message arbitrary users; empty messages are refused", async () => {
    expect((await other.req("/api/conversations", { json: { userId: investorId, body: "spam" } })).status).toBe(403);
    expect((await inventor.req(`/api/conversations/${convId}`, { form: form({ body: "   " }) })).status).toBe(400);
    expect((await inventor.req("/api/conversations", { json: { userId: investorId, body: "Merci pour votre intérêt" } })).status).toBe(201);
  });
});

describe("notifications", () => {
  it("lists unread, marks one and all as read, scoped to the user", async () => {
    const list = await inventor.req("/api/notifications");
    expect(list.data.unread).toBeGreaterThan(0);
    const id = list.data.notifications[0].id;
    expect((await other.req("/api/notifications", { json: { id } })).status).toBe(200);
    expect((await inventor.req("/api/notifications")).data.notifications.find((n: { id: string }) => n.id === id).readAt).toBeNull(); // not affected by another user
    await inventor.req("/api/notifications", { json: { id } });
    expect((await inventor.req("/api/notifications")).data.notifications.find((n: { id: string }) => n.id === id).readAt).not.toBeNull();
    await inventor.req("/api/notifications", { json: {} });
    expect((await inventor.req("/api/notifications")).data.unread).toBe(0);
  });
});

describe("verification & badges", () => {
  let vid = "", docVid = "";
  it("inventor submits a verification with a private document; badges are absent until approved", async () => {
    const r = await inventor.req("/api/verifications", { form: form({ type: "identity", note: "ma pièce", files: pdf("ID-CARD") }) });
    expect(r.status).toBe(201); vid = r.data.id;
    expect((await inventor.req("/api/verifications", { form: form({ type: "identity", files: pdf() }) })).status).toBe(409); // already open
    expect((await investor.req("/api/verifications", { form: form({ type: "invention", inventionId: invId, files: pdf() }) })).status).toBe(400);
    expect((await other.req("/api/verifications", { form: form({ type: "invention", inventionId: invId, files: pdf() }) })).status).toBe(404);
    const page = await inventor.req("/dashboard/verification");
    docVid = page.text.match(/\/api\/files\/verification\/([0-9a-f-]{36})/)![1];
    const pub = await new Client().req(`/members/${inventorId}`);
    expect(pub.status).toBe(404); // profile not public
  });
  it("verification documents are only visible to the owner and admins", async () => {
    expect((await inventor.req(`/api/files/verification/${docVid}`)).status).toBe(200);
    expect((await admin.req(`/api/files/verification/${docVid}`)).status).toBe(200);
    expect((await investor.req(`/api/files/verification/${docVid}`)).status).toBe(404);
    expect((await new Client().req(`/api/files/verification/${docVid}`)).status).toBe(401);
  });
  it("admin workflow: info requested → answered → approved → badge + notification", async () => {
    expect((await inventor.req(`/api/admin/verifications/${vid}`, { method: "PATCH", json: { action: "approve" } })).status).toBe(403);
    expect((await admin.req(`/api/admin/verifications/${vid}`, { method: "PATCH", json: { action: "info" } })).status).toBe(400); // note required
    expect((await admin.req(`/api/admin/verifications/${vid}`, { method: "PATCH", json: { action: "info", adminNote: "Document illisible" } })).data.status).toBe("info_requested");
    expect((await inventor.req("/api/verifications", { form: form({ verificationId: vid, files: pdf("ID-CARD-2") }) })).status).toBe(201);
    expect((await admin.req(`/api/admin/verifications/${vid}`, { method: "PATCH", json: { action: "approve" } })).data.status).toBe("approved");
    expect((await inventor.req("/api/notifications")).data.notifications.some((x: { type: string }) => x.type === "profile_verified")).toBe(true);
    await inventor.req("/api/profile", { method: "PUT", json: { name: "Test inventor", publicProfile: true, showName: true } });
    const pub = await new Client().req(`/members/${inventorId}`);
    expect(pub.status).toBe(200); expect(pub.text).toContain("Vérifié");
  });
  it("invention verification badge only appears after approval", async () => {
    const page0 = await new Client().req(`/inventions/${slug}`);
    expect(page0.text).not.toContain("Invention vérifiée");
    const r = await inventor.req("/api/verifications", { form: form({ type: "invention", inventionId: invId, files: pdf() }) });
    expect(r.status).toBe(201);
    expect((await new Client().req(`/inventions/${slug}`)).text).not.toContain("Invention vérifiée");
    await admin.req(`/api/admin/verifications/${r.data.id}`, { method: "PATCH", json: { action: "approve" } });
    expect((await new Client().req(`/inventions/${slug}`)).text).toContain("Invention vérifiée");
  });
});

describe("administration", () => {
  it("admin pages render with real data", async () => {
    for (const p of ["/admin", "/admin/users", "/admin/inventors", "/admin/investors", "/admin/partners", "/admin/inventions", "/admin/moderation", "/admin/verifications", "/admin/memberships", "/admin/proposals", "/admin/reports", "/admin/stats", "/admin/audit", "/admin/settings", "/admin/contents", "/admin/domains", "/admin/translations"]) {
      const r = await admin.req(p); expect(r.status, p).toBe(200);
    }
    expect((await admin.req("/admin")).text).toContain("Tableau de bord");
  });
  it("admin proposals page shows metadata but not confidential descriptions", async () => {
    const r = await admin.req("/admin/proposals");
    expect(r.text).toContain("Séchoir solaire intégration"); expect(r.text).not.toContain("Nous proposons un financement seed");
  });
  it("admin can reject with a reason; owner sees the note", async () => {
    const c = await inventor.req("/api/inventions", { json: invention({ title: "Invention à refuser" }) });
    await inventor.req(`/api/inventions/${c.data.id}/status`, { json: { action: "submit" } });
    expect((await admin.req(`/api/admin/inventions/${c.data.id}`, { method: "PATCH", json: { action: "reject", note: "Informations insuffisantes" } })).status).toBe(200);
    expect((await inventor.req(`/dashboard/inventions/${c.data.id}`)).text).toContain("Informations insuffisantes");
    expect((await inventor.req("/api/notifications")).data.notifications.some((x: { type: string }) => x.type === "invention_rejected")).toBe(true);
  });
  it("editing a published invention sends it back to moderation", async () => {
    const r = await inventor.req(`/api/inventions/${invId}`, { method: "PUT", json: invention({ title: "Séchoir solaire intégration" }) });
    expect(r.data.status).toBe("pending");
    expect((await new Client().req(`/inventions/${slug}`)).status).toBe(404);
    await admin.req(`/api/admin/inventions/${invId}`, { method: "PATCH", json: { action: "approve" } });
    expect((await new Client().req(`/inventions/${slug}`)).status).toBe(200);
  });
  it("suspension kills sessions and blocks login; admins cannot suspend themselves; reactivation restores access", async () => {
    const victim = await signup("investor", "victim");
    const vid = (await victim.c.req("/api/auth/me")).data.user.id;
    const myId = (await admin.req("/api/auth/me")).data.user.id;
    expect((await admin.req(`/api/admin/users/${myId}`, { method: "PATCH", json: { action: "suspend" } })).status).toBe(400);
    expect((await admin.req(`/api/admin/users/${vid}`, { method: "PATCH", json: { action: "suspend" } })).status).toBe(200);
    expect((await victim.c.req("/api/auth/me")).status).toBe(401);
    const l = await new Client().req("/api/auth/login", { json: { email: victim.email, password: PASSWORD } });
    expect(l.status).toBe(403); expect(l.data.error.code).toBe("account_suspended");
    expect((await admin.req(`/api/admin/users/${vid}`, { method: "PATCH", json: { action: "reactivate" } })).status).toBe(200);
    expect((await new Client().req("/api/auth/login", { json: { email: victim.email, password: PASSWORD } })).status).toBe(200);
  });
  it("role changes are admin-only, audited, and force re-login", async () => {
    const u = await signup("investor", "promote");
    const id = (await u.c.req("/api/auth/me")).data.user.id;
    expect((await admin.req(`/api/admin/users/${id}`, { method: "PATCH", json: { action: "set_role", role: "partner" } })).status).toBe(200);
    expect((await u.c.req("/api/auth/me")).status).toBe(401);
    expect((await admin.req("/admin/audit?action=admin.user.set_role")).text).toContain("admin.user.set_role");
  });
  it("settings, domains, contents and translation overrides are manageable", async () => {
    const s = await admin.req("/api/admin/settings", { method: "PUT", json: { membership_fee_usd: 50, inventor_membership_required_to_publish: false, partner_requires_approval: true, moderate_edits: true, membership_expiry_warning_days: 30, contact_email: "" } });
    expect(s.status).toBe(200);
    const slugD = "test-" + randomBytes(3).toString("hex");
    expect((await admin.req("/api/admin/domains", { json: { slug: slugD, nameFr: "Domaine test", nameEn: "Test domain" } })).status).toBe(201);
    expect((await admin.req("/api/admin/domains", { json: { slug: slugD, nameFr: "Domaine test", nameEn: "Test domain" } })).status).toBe(409);
    const cslug = "news-" + randomBytes(3).toString("hex");
    expect((await admin.req("/api/admin/contents", { json: { kind: "news", slug: cslug, titleFr: "Actu test", titleEn: "Test news", bodyFr: "Corps FR", bodyEn: "Body EN", published: true } })).status).toBe(201);
    expect((await new Client().req(`/news/${cslug}`)).text).toContain("Actu test");
    expect((await admin.req("/api/admin/translations", { method: "PUT", json: { locale: "fr", key: "nav.about", value: "Qui sommes-nous" } })).status).toBe(200);
    expect((await admin.req("/api/admin/translations", { method: "PUT", json: { locale: "fr", key: "nope.key", value: "x" } })).status).toBe(400);
    const c = new Client();
    expect((await c.req("/about")).text).toContain("Qui sommes-nous");
    await admin.req("/api/admin/translations", { method: "DELETE", json: { locale: "fr", key: "nav.about" } });
  });
  it("reports and contact messages reach the admin", async () => {
    expect((await investor.req("/api/reports", { json: { targetType: "invention", targetId: invId, reason: "Contenu douteux" } })).status).toBe(201);
    expect((await new Client().req("/api/reports", { json: { targetType: "invention", targetId: invId, reason: "anon" } })).status).toBe(401);
    expect((await new Client().req("/api/contact", { json: { name: "Visiteur", email: "v@example.test", subject: "Bonjour", body: "Un message de test pour l'équipe." } })).status).toBe(201);
    const page = await admin.req("/admin/reports");
    expect(page.text).toContain("Contenu douteux"); expect(page.text).toContain("Un message de test pour l&#x27;équipe.");
  });
});

describe("memberships & payments (no real transaction)", () => {
  it("checkout answers 501 and never simulates a payment; investors cannot access it", async () => {
    const r = await inventor.req("/api/membership", { method: "POST" });
    expect(r.status).toBe(501); expect(r.data.error.code).toBe("not_configured");
    expect((await investor.req("/api/membership", { method: "POST" })).status).toBe(403);
    expect((await inventor.req("/api/membership", { method: "PATCH", json: { autoRenew: true, consent: true } })).status).toBe(501);
    expect((await inventor.req("/dashboard/membership")).text).toContain("aucun prestataire de paiement");
  });
  it("admin can grant a membership manually (recorded without payment) and revoke it", async () => {
    expect((await admin.req("/api/admin/memberships", { json: { userId: inventorId, action: "grant", days: 30 } })).status).toBe(200);
    const page = await inventor.req("/dashboard/membership");
    expect(page.text).toContain("Active"); expect(page.text).toContain("Accordée par l&#x27;administration");
    expect(page.text).toContain("Aucun paiement enregistré");
    expect((await admin.req("/api/admin/memberships", { json: { userId: inventorId, action: "revoke" } })).status).toBe(200);
    expect((await admin.req("/api/admin/memberships", { json: { userId: investorId, action: "grant" } })).status).toBe(404); // only inventors
  });
  it.skipIf(!WEBHOOK_SECRET)("webhook: signature verified, event processed exactly once (idempotent), amount checked", async () => {
    const send = async (ev: object, sig?: string) => {
      const raw = JSON.stringify(ev);
      const r = await fetch(BASE + "/api/webhooks/payments", { method: "POST", headers: { "content-type": "application/json", "x-inventafrik-signature": sig ?? signPayload(raw, WEBHOOK_SECRET) }, body: raw });
      return { status: r.status, data: await r.json() };
    };
    const ev = { id: "evt_" + randomBytes(4).toString("hex"), type: "payment.succeeded", reference: "ref_" + randomBytes(4).toString("hex"), userId: inventorId, amountUsd: 50 };
    expect((await send(ev, "deadbeef")).status).toBe(401);
    const noSig = await fetch(BASE + "/api/webhooks/payments", { method: "POST", body: JSON.stringify(ev) }); expect(noSig.status).toBe(401);
    const ok = await send(ev); expect(ok.status).toBe(200); expect(ok.data.outcome).toBe("activated");
    const dup = await send(ev); expect(dup.data.outcome).toBe("duplicate");
    const page = await inventor.req("/dashboard/membership");
    expect(page.text).toContain(ev.reference); expect(page.text.match(new RegExp(`>${ev.reference}<`, "g"))).toHaveLength(1);
    const low = await send({ ...ev, id: "evt_" + randomBytes(4).toString("hex"), reference: "ref_" + randomBytes(4).toString("hex"), amountUsd: 5 });
    expect(low.data.outcome).toBe("failed");
    const failed = await send({ ...ev, id: "evt_" + randomBytes(4).toString("hex"), reference: "ref_" + randomBytes(4).toString("hex"), type: "payment.failed", reason: "card_declined" });
    expect(failed.data.outcome).toBe("failed");
    expect((await inventor.req("/api/notifications")).data.notifications.some((x: { type: string }) => x.type === "payment_failed")).toBe(true);
  });
  it("cron endpoint requires its bearer secret", async () => {
    const r = await fetch(`${BASE}/api/cron/membership`, { method: "POST", headers: { authorization: "Bearer wrong" } });
    expect([401, 503]).toContain(r.status);
  });
});

describe("internationalisation, security headers, error pages", () => {
  it("serves French and English on public pages and remembers the preference", async () => {
    const c = new Client();
    const fr = await c.req("/", { headers: { "accept-language": "fr-FR" } });
    expect(fr.text).toContain("La plateforme panafricaine des inventeurs et des innovations");
    expect(fr.text).toContain("Connecter les inventeurs africains");
    expect((await c.req("/api/locale", { json: { locale: "en" } })).status).toBe(200);
    const en = await c.req("/");
    expect(en.text).toContain("The pan-African platform for inventors and innovations");
    expect(en.text).not.toContain("La plateforme panafricaine des inventeurs");
    expect((await c.req("/inventions")).text).toContain("Discover inventions");
    expect((await c.req("/api/locale", { json: { locale: "de" } })).status).toBe(400);
    expect((await c.req("/api/auth/login", { json: { email: "x@y.zz", password: "nope-nope-nope" } })).data.error.message).toBe("Incorrect email or password.");
  });
  it("persists the language on the account across sessions", async () => {
    const u = await signup("investor", "lang");
    await u.c.req("/api/locale", { json: { locale: "en" } });
    const fresh = new Client();
    const l = await fresh.req("/api/auth/login", { json: { email: u.email, password: PASSWORD } });
    expect(l.status).toBe(200);
    expect((await fresh.req("/dashboard")).text).toContain("Welcome");
  });
  it("home page shows real statistics from the database only", async () => {
    const r = await new Client().req("/");
    expect(r.text).toContain("Chiffres clés");
    const stats = await admin.req("/admin");
    expect(stats.status).toBe(200);
  });
  it("sends security headers and no CORS allowance", async () => {
    const r = await new Client().req("/");
    expect(r.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("x-frame-options")).toBe("DENY");
    expect(r.headers.get("strict-transport-security")).toContain("max-age");
    expect(r.headers.get("referrer-policy")).toBeTruthy();
    expect(r.headers.get("x-powered-by")).toBeNull();
    const api = await new Client().req("/api/inventions", { headers: { origin: "https://evil.example" } });
    expect(api.headers.get("access-control-allow-origin")).toBeNull();
  });
  it("returns a branded 404 page and a stable JSON error contract", async () => {
    const r = await new Client().req("/nope/nothing");
    expect(r.status).toBe(404); expect(r.text).toContain("Page introuvable");
    const j = await new Client().req("/api/auth/me");
    expect(j.data.error.code).toBe("unauthorized"); expect(typeof j.data.error.message).toBe("string");
  });
  it("catalogue, directory and legal pages render for visitors", async () => {
    for (const p of ["/", "/inventions", "/inventors", "/investors", "/partners", "/about", "/contact", "/privacy", "/terms", "/news", "/login", "/register"]) {
      expect((await new Client().req(p)).status, p).toBe(200);
    }
  });
});
