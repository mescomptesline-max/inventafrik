import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Storage abstraction.
 *  - "public"  bucket → public media (invention images, avatars). Served through /media/<key>.
 *  - "private" bucket → confidential files. NEVER served directly: only via authorised API routes (/api/files/...).
 *
 * Drivers: `local` (default, filesystem under STORAGE_LOCAL_DIR) and `r2` (Cloudflare R2 – to be wired, see README).
 */
export type Bucket = "public" | "private";
export type StoredObject = { body: Buffer; contentType: string };

export interface StorageDriver {
  put(bucket: Bucket, key: string, body: Buffer, contentType: string): Promise<void>;
  get(bucket: Bucket, key: string): Promise<StoredObject | null>;
  delete(bucket: Bucket, key: string): Promise<void>;
}

const KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,200}$/;
export const isSafeKey = (key: string) => KEY_RE.test(key) && !key.includes("..") && !key.includes("//");

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf", txt: "text/plain",
};
export const mimeFromKey = (key: string) => MIME_BY_EXT[key.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";

function localDriver(): StorageDriver {
  const root = process.env.STORAGE_LOCAL_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), ".storage");
  const full = (bucket: Bucket, key: string) => {
    if (!isSafeKey(key)) throw new Error("unsafe storage key");
    return path.join(/*turbopackIgnore: true*/ root, bucket, key);
  };
  return {
    async put(bucket, key, body) {
      const p = full(bucket, key);
      await mkdir(path.dirname(p), { recursive: true });
      await writeFile(p, body);
    },
    async get(bucket, key) {
      try {
        return { body: await readFile(full(bucket, key)), contentType: mimeFromKey(key) };
      } catch {
        return null;
      }
    },
    async delete(bucket, key) {
      await rm(full(bucket, key), { force: true });
    },
  };
}

function r2Driver(): StorageDriver {
  const notReady = () => {
    throw new Error(
      "R2 driver not wired: on Cloudflare Workers bind R2 buckets (PUBLIC_BUCKET / PRIVATE_BUCKET) and implement this interface with env.<BUCKET>.put/get/delete. See README → Cloudflare.",
    );
  };
  return { put: async () => notReady(), get: async () => notReady(), delete: async () => notReady() };
}

let driver: StorageDriver | null = null;
export function storage(): StorageDriver {
  driver ??= process.env.STORAGE_DRIVER === "r2" ? r2Driver() : localDriver();
  return driver;
}

export const publicUrl = (key: string | null | undefined) => (key ? `/media/${key}` : null);
