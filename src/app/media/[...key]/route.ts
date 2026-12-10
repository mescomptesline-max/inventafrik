import { isSafeKey, mimeFromKey, storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Serves the PUBLIC bucket only (invention images, avatars). Private files are never reachable from here.
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  const mime = mimeFromKey(key);
  if (!isSafeKey(key) || !mime.startsWith("image/")) return new Response("Not found", { status: 404 });
  const obj = await storage().get("public", key);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(obj.body), {
    headers: {
      "Content-Type": obj.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
