import { randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { BACKUP_CODE_ALPHABET, BACKUP_CODE_COUNT, normaliseBackupCode } from "@/domain/auth-policy";

// Backup codes for when the authenticator app is not available.
// They are shown once, stored only as salted scrypt hashes, and each one works once.

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, keyLength: number) => Promise<Buffer>;
const KEY_LENGTH = 32;

// Makes a set of different random codes in the XXXX-XXXX format.
export function generateBackupCodes(count = BACKUP_CODE_COUNT): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    // randomInt uses the operating system's secure random source.
    let raw = "";
    for (let i = 0; i < 8; i++) raw += BACKUP_CODE_ALPHABET[randomInt(BACKUP_CODE_ALPHABET.length)];
    codes.add(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return [...codes];
}

// Turns a code into the stored form "scrypt$<salt>$<hash>". The code itself is never stored.
export async function hashBackupCode(code: string): Promise<string> {
  const normal = normaliseBackupCode(code);
  if (!normal) throw new Error("Not a backup code");

  const salt = randomBytes(16);
  const hash = await scrypt(normal, salt, KEY_LENGTH);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

// Checks a typed code against one stored hash.
export async function backupCodeMatches(input: string, stored: string): Promise<boolean> {
  // Reject badly formed input or stored values straight away.
  const normal = normaliseBackupCode(input);
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (!normal || scheme !== "scrypt" || !saltHex || !hashHex) return false;

  // Hash the typed code with the same salt and compare in constant time.
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(normal, Buffer.from(saltHex, "hex"), expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Finds which unused code matched, or null. Every code is checked so the timing does not give anything away.
export async function findMatchingCode(input: string, unused: { id: string; code_hash: string }[]): Promise<string | null> {
  let found: string | null = null;
  for (const row of unused) {
    const matches = await backupCodeMatches(input, row.code_hash);
    if (matches && !found) found = row.id;
  }
  return found;
}
