import { randomUUID } from "node:crypto";

export type Sniffed = { mime: string; ext: string };

/** Detect the real content type from magic bytes — the client-declared type is never trusted. */
export function sniff(buf: Uint8Array): Sniffed | null {
  const b = buf;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return { mime: "image/png", ext: "png" };
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (b.length >= 5 && String.fromCharCode(...b.slice(0, 5)) === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  // plain text: no NUL / control bytes in the first 4 KB
  const sample = b.slice(0, 4096);
  if (sample.length > 0 && sample.every((c) => c === 9 || c === 10 || c === 13 || c >= 32)) return { mime: "text/plain", ext: "txt" };
  return null;
}

export class UploadError extends Error {
  constructor(public code: "file_type" | "file_size" | "file_required") {
    super(code);
  }
}

export type CleanUpload = { buffer: Buffer; mime: string; ext: string; size: number; filename: string };

export async function validateUpload(file: unknown, allowed: readonly string[], maxBytes: number): Promise<CleanUpload> {
  if (!(file instanceof File) || file.size === 0) throw new UploadError("file_required");
  if (file.size > maxBytes) throw new UploadError("file_size");
  const buffer = Buffer.from(await file.arrayBuffer());
  const real = sniff(buffer);
  if (!real || !allowed.includes(real.mime)) throw new UploadError("file_type");
  return { buffer, mime: real.mime, ext: real.ext, size: buffer.length, filename: safeFilename(file.name, real.ext) };
}

export function safeFilename(name: string, ext: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base.replace(/[^\p{L}\p{N}._ -]/gu, "_").replace(/\.{2,}/g, ".").slice(0, 100);
  return cleaned || `file.${ext}`;
}

export const newKey = (prefix: string, ext: string) => `${prefix}/${randomUUID()}.${ext}`;
