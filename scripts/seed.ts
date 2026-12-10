/**
 * Seed script.
 *   npx tsx scripts/seed.ts reference        → innovation domains + default pages (safe everywhere, idempotent)
 *   npx tsx scripts/seed.ts admin            → creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME (no default password)
 *   npx tsx scripts/seed.ts demo             → DEMO data (refused when APP_ENV=production). Everything is flagged is_demo=true.
 *   npx tsx scripts/seed.ts purge-demo       → deletes the demo data
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import { domains, inventionMedia, inventions, profiles, users } from "../src/db/schema";
import { hashPassword, passwordIssue } from "../src/lib/password";
import { regionOf } from "../src/lib/constants";

const DOMAINS = [
  ["agriculture", "wheat", "Agriculture & agro-industrie", "Agriculture & agribusiness"],
  ["health", "heart-pulse", "Santé & biotechnologies", "Health & biotechnology"],
  ["energy", "zap", "Énergie & énergies renouvelables", "Energy & renewables"],
  ["ict", "cpu", "Numérique & IA", "Digital & AI"],
  ["water", "droplets", "Eau & assainissement", "Water & sanitation"],
  ["industry", "factory", "Industrie & manufacture", "Industry & manufacturing"],
  ["environment", "recycle", "Environnement & recyclage", "Environment & recycling"],
  ["education", "graduation-cap", "Éducation & formation", "Education & training"],
  ["fintech", "landmark", "Finance & fintech", "Finance & fintech"],
  ["transport", "truck", "Transport & logistique", "Transport & logistics"],
  ["construction", "hammer", "Construction & habitat", "Construction & housing"],
] as const;

async function reference() {
  for (const [i, [slug, icon, fr, en]] of DOMAINS.entries()) {
    await db.insert(domains).values({ slug, icon, nameFr: fr, nameEn: en, position: i }).onConflictDoNothing();
  }
  console.log(`✔ ${DOMAINS.length} domains ensured`);
}

async function admin() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase(), password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD are required");
  if (passwordIssue(password)) throw new Error("ADMIN_PASSWORD too weak (12+ chars, letters and digits)");
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) { console.log("✔ admin already exists"); return; }
  const [u] = await db.insert(users).values({ email, name: process.env.ADMIN_NAME ?? "Administrator", passwordHash: await hashPassword(password), role: "admin", status: "active" }).returning({ id: users.id });
  await db.insert(profiles).values({ userId: u.id });
  console.log("✔ admin created:", email);
}

const DEMO_PASSWORD = process.env.DEMO_PASSWORD;
async function demo() {
  if (process.env.APP_ENV === "production") throw new Error("Refusing to seed demo data in production");
  if (!DEMO_PASSWORD || passwordIssue(DEMO_PASSWORD)) throw new Error("Set DEMO_PASSWORD (12+ chars, letters+digits) to create demo accounts");
  await reference();
  const hash = await hashPassword(DEMO_PASSWORD);
  const mk = async (email: string, name: string, role: "inventor" | "investor" | "partner", p: Partial<typeof profiles.$inferInsert>) => {
    const [ex] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (ex) return ex.id;
    const [u] = await db.insert(users).values({ email, name, role, passwordHash: hash, isDemo: true }).returning({ id: users.id });
    await db.insert(profiles).values({ userId: u.id, publicProfile: true, showName: true, ...p });
    return u.id;
  };
  const a = await mk("demo.inventor1@example.test", "Aminata Diallo (DEMO)", "inventor", { country: "SN", city: "Dakar", organization: "Atelier Solaire", headline: "Ingénieure en énergies renouvelables", bio: "Profil de démonstration." });
  const b = await mk("demo.inventor2@example.test", "Kwame Mensah (DEMO)", "inventor", { country: "GH", city: "Accra", headline: "Agronome", bio: "Profil de démonstration." });
  await mk("demo.investor@example.test", "Demo Capital (DEMO)", "investor", { country: "FR", organization: "Demo Capital", investorType: "venture_capital", investMinUsd: 50000, investMaxUsd: 500000, sectors: ["energy", "agriculture"], targetCountries: ["SN", "GH", "KE"] });
  await mk("demo.partner@example.test", "Demo Labs (DEMO)", "partner", { country: "ZA", organization: "Demo Labs", partnerType: "laboratory", services: "Prototypage et essais (démo)." });
  const dom = new Map((await db.select().from(domains)).map((d) => [d.slug, d.id]));
  const items = [
    { owner: a, slug: "demo-sechoir-solaire", title: "Séchoir solaire modulaire (DEMO)", domain: "energy", country: "SN", stage: "prototype" as const, summary: "Séchoir solaire à faible coût pour fruits et céréales, conçu pour les coopératives rurales. Fiche de démonstration.", needsFinancing: true, financingAmountUsd: 80000, needsManufacturer: true },
    { owner: b, slug: "demo-capteur-sol", title: "Capteur d'humidité du sol sans fil (DEMO)", domain: "agriculture", country: "GH", stage: "tested" as const, summary: "Capteur LoRa autonome mesurant l'humidité et la salinité du sol pour optimiser l'irrigation. Fiche de démonstration.", needsPartnership: true, needsLicense: true },
    { owner: a, slug: "demo-filtre-eau", title: "Filtre à eau en céramique locale (DEMO)", domain: "water", country: "SN", stage: "market_ready" as const, summary: "Filtre ménager en céramique produite localement, éliminant 99 % des bactéries. Fiche de démonstration.", needsDistributor: true, needsFinancing: true, financingAmountUsd: 30000 },
  ];
  for (const it of items) {
    const [ex] = await db.select({ id: inventions.id }).from(inventions).where(eq(inventions.slug, it.slug)).limit(1);
    if (ex) continue;
    await db.insert(inventions).values({
      ownerId: it.owner, slug: it.slug, title: it.title, summary: it.summary, domainId: dom.get(it.domain), country: it.country, region: regionOf(it.country),
      stage: it.stage, status: "published", publishedAt: new Date(), isDemo: true,
      description: `${it.summary}\n\nDescription détaillée de démonstration, visible uniquement par les utilisateurs connectés.`,
      problem: "Problème identifié (démonstration).", solution: "Solution proposée (démonstration).", technicalSpecs: "Caractéristiques techniques (démonstration).",
      needsFinancing: it.needsFinancing ?? false, financingAmountUsd: it.financingAmountUsd ?? null, needsPartnership: it.needsPartnership ?? false,
      needsLicense: it.needsLicense ?? false, needsManufacturer: it.needsManufacturer ?? false, needsDistributor: it.needsDistributor ?? false,
    });
  }
  void inventionMedia;
  console.log("✔ demo data created (all flagged is_demo)");
}

async function purge() {
  await db.delete(inventions).where(eq(inventions.isDemo, true));
  await db.delete(users).where(eq(users.isDemo, true));
  console.log("✔ demo data purged");
}

const cmd = process.argv[2];
const run = { reference, admin, demo, "purge-demo": purge }[cmd as "reference"];
if (!run) { console.error("usage: seed.ts reference|admin|demo|purge-demo"); process.exit(1); }
run().then(() => pool.end()).catch((e) => { console.error(e.message ?? e); pool.end(); process.exit(1); });
