import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { dictionaries, makeT, translate } from "@/lib/i18n/core";
import { hashPassword, passwordIssue, verifyPassword } from "@/lib/password";
import { signPayload, verifySignature } from "@/lib/payments";
import { isSafeKey } from "@/lib/storage";
import { UploadError, safeFilename, sniff, validateUpload } from "@/lib/uploads";
import { inventionSchema, loginSchema, parseVideoUrl, registerSchema, slugify } from "@/lib/validation";
import { AFRICAN_COUNTRIES, regionOf } from "@/lib/constants";

const testRegistrationPassword = `Test-${randomBytes(16).toString("base64url")}!9a`;

describe("password hashing", () => {
  it("uses Argon2id and verifies correctly", async () => {
    const h = await hashPassword("Correct-Horse-9");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(h).not.toContain("Correct-Horse-9");
    expect(await verifyPassword(h, "Correct-Horse-9")).toBe(true);
    expect(await verifyPassword(h, "wrong-password-1")).toBe(false);
    expect(await verifyPassword("not-a-hash", "x")).toBe(false);
  });
  it("enforces the password policy", () => {
    expect(passwordIssue("short1")).toBe("too_short");
    expect(passwordIssue("onlyletterslongenough")).toBe("weak");
    expect(passwordIssue("1234567890123456")).toBe("weak");
    expect(passwordIssue("LongEnough-Pass-12")).toBeNull();
  });
});

describe("validation", () => {
  const base = { name: "Test User", email: "A@B.COM", password: testRegistrationPassword, acceptTerms: true };
  it("never allows self-registration as admin (privilege escalation)", () => {
    expect(registerSchema.safeParse({ ...base, role: "admin" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, role: "inventor" }).success).toBe(true);
    expect(registerSchema.parse({ ...base, role: "investor" }).email).toBe("a@b.com");
  });
  it("requires terms acceptance", () => {
    expect(registerSchema.safeParse({ ...base, role: "inventor", acceptTerms: false }).success).toBe(false);
  });
  it("validates login input", () => {
    expect(loginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
  });
  it("validates invention input (stage, country, numbers)", () => {
    const ok = { title: "Solar dryer", summary: "A summary that is long enough to pass.", country: "SN", stage: "prototype", needsFinancing: "true", financingAmountUsd: "5000" };
    const r = inventionSchema.parse(ok);
    expect(r.needsFinancing).toBe(true);
    expect(r.financingAmountUsd).toBe(5000);
    expect(inventionSchema.safeParse({ ...ok, stage: "hacked" }).success).toBe(false);
    expect(inventionSchema.safeParse({ ...ok, country: "ZZ" }).success).toBe(false);
    expect(inventionSchema.safeParse({ ...ok, financingAmountUsd: "-5" }).success).toBe(false);
  });
  it("only accepts https YouTube/Vimeo videos", () => {
    expect(parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toContain("youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(parseVideoUrl("https://vimeo.com/123456789")).toBe("https://player.vimeo.com/video/123456789");
    expect(parseVideoUrl("http://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(parseVideoUrl("https://evil.example/video")).toBeNull();
    expect(parseVideoUrl("javascript:alert(1)")).toBeNull();
  });
  it("slugifies safely", () => {
    expect(slugify("Séchoir solaire — modulaire!")).toBe("sechoir-solaire-modulaire");
  });
  it("maps African countries to regions", () => {
    expect(regionOf("SN")).toBe("west");
    expect(regionOf("KE")).toBe("east");
    expect(regionOf("FR")).toBeNull();
    expect(Object.keys(AFRICAN_COUNTRIES).length).toBeGreaterThanOrEqual(54);
  });
});

describe("upload verification", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  it("detects real types from magic bytes", () => {
    expect(sniff(png)?.mime).toBe("image/png");
    expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
    expect(sniff(new TextEncoder().encode("%PDF-1.7 ..."))?.mime).toBe("application/pdf");
    expect(sniff(new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0, 0, 0]))).toBeNull(); // Windows executable
  });
  it("rejects a disguised executable even with an image mime type/extension", async () => {
    const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0])], "photo.png", { type: "image/png" });
    await expect(validateUpload(exe, ["image/png"], 1000)).rejects.toMatchObject({ code: "file_type" });
  });
  it("rejects oversized and missing files, and disallowed types", async () => {
    await expect(validateUpload(new File([png], "a.png"), ["image/png"], 5)).rejects.toBeInstanceOf(UploadError);
    await expect(validateUpload(null, ["image/png"], 100)).rejects.toMatchObject({ code: "file_required" });
    await expect(validateUpload(new File([new TextEncoder().encode("%PDF-1.4")], "a.pdf"), ["image/png"], 100)).rejects.toMatchObject({ code: "file_type" });
  });
  it("accepts a valid PNG and ignores the declared mime", async () => {
    const r = await validateUpload(new File([png], "../../etc/x.png", { type: "application/x-evil" }), ["image/png"], 100);
    expect(r.mime).toBe("image/png");
    expect(r.filename).not.toContain("/");
  });
  it("sanitises filenames", () => {
    expect(safeFilename("..\\..\\boot<script>.pdf", "pdf")).not.toMatch(/[\\/<>]/);
  });
});

describe("storage keys (path traversal)", () => {
  it("rejects unsafe keys", () => {
    for (const k of ["../secret", "a/../b", "/etc/passwd", "a//b", "a\\b", "", "a b"]) expect(isSafeKey(k)).toBe(false);
    expect(isSafeKey("inventions/abc/0f8fad5b-d9cb-469f-a165-70867728950e.png")).toBe(true);
  });
});

describe("payment webhook signature", () => {
  it("accepts only the correct HMAC and rejects tampering", () => {
    const body = JSON.stringify({ id: "evt_1" });
    const sig = signPayload(body, "secret");
    expect(verifySignature(body, sig, "secret")).toBe(true);
    expect(verifySignature(body + " ", sig, "secret")).toBe(false);
    expect(verifySignature(body, sig, "other")).toBe(false);
    expect(verifySignature(body, null, "secret")).toBe(false);
    expect(verifySignature(body, "zz", "secret")).toBe(false);
  });
});

describe("i18n", () => {
  const fr = dictionaries.fr as Record<string, string>, en = dictionaries.en as Record<string, string>;
  it("FR and EN define exactly the same keys, all non-empty", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(fr).sort());
    for (const k of Object.keys(fr)) { expect(fr[k].length, `fr:${k}`).toBeGreaterThan(0); expect(en[k].length, `en:${k}`).toBeGreaterThan(0); }
  });
  it("keeps the same {placeholders} in both languages", () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const k of Object.keys(fr)) expect(ph(en[k]), k).toBe(ph(fr[k]));
  });
  it("official slogans and interpolation work", () => {
    expect(fr["app.tagline"]).toBe("Connecter les inventeurs africains !");
    expect(en["app.tagline"]).toBe("Connecting African Inventors!");
    expect(translate("en", "notif.message_received", { name: "Ada" })).toBe("New message from Ada.");
    expect(makeT("fr")("hero.title")).toBe("La plateforme panafricaine des inventeurs et des innovations");
    expect(makeT("fr", { "nav.home": "Maison" })("nav.home")).toBe("Maison");
  });
});
