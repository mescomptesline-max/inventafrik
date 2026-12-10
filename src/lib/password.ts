import { hash, verify } from "@node-rs/argon2";

// Argon2id (OWASP-recommended minimum parameters: m=19 MiB, t=2, p=1).
const OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export async function hashPassword(password: string): Promise<string> {
  return hash(password, OPTS);
}

export async function verifyPassword(hashed: string, password: string): Promise<boolean> {
  try {
    return await verify(hashed, password);
  } catch {
    return false;
  }
}

// Pre-computed dummy hash to equalise timing when the account does not exist.
let dummy: Promise<string> | null = null;
export async function dummyVerify(password: string) {
  dummy ??= hashPassword("dummy-password-for-timing");
  await verifyPassword(await dummy, password);
}

export function passwordIssue(pw: string): string | null {
  if (pw.length < 12) return "too_short";
  if (pw.length > 200) return "too_long";
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "weak";
  return null;
}
