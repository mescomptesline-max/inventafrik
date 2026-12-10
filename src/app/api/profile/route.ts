import { NextRequest } from "next/server";
import { proxyAuth } from "@/lib/auth-proxy";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) { return proxyAuth(req, "/api/v1/profile", "GET"); }
export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const adapted = {
    name: body.name,
    countryCode: body.country ?? body.countryCode,
    city: body.city,
    organization: body.organization,
    biography: body.bio ?? body.biography,
    website: body.website,
    locale: body.locale,
    professionalTitle: body.headline ?? body.professionalTitle,
    yearsExperience: body.experience ?? body.yearsExperience,
    investorType: body.investorType,
    sectors: body.sectors,
    regions: body.targetCountries ?? body.regions,
    investmentMinUsdCents: Number.isFinite(body.investMinUsd) ? Math.round(body.investMinUsd * 100) : body.investmentMinUsdCents,
    investmentMaxUsdCents: Number.isFinite(body.investMaxUsd) ? Math.round(body.investMaxUsd * 100) : body.investmentMaxUsdCents,
    partnerType: body.partnerType,
    services: body.services,
  };
  const rewritten = new Request(req.url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(adapted) });
  return proxyAuth(rewritten as NextRequest, "/api/v1/profile", "PATCH");
}
export async function PATCH(req: NextRequest) { return proxyAuth(req, "/api/v1/profile", "PATCH"); }
