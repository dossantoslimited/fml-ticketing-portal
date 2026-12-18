import { describe, expect, it } from "vitest";
import { BACKUP_CODE_ALPHABET } from "@/domain/auth-policy";
import { backupCodeMatches, findMatchingCode, generateBackupCodes, hashBackupCode } from "./backup-codes";

describe("backup codes", () => {
  it("makes 8 different codes in the XXXX-XXXX format from the safe alphabet", () => {
    const codes = generateBackupCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    for (const c of codes) {
      expect(c).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect([...c.replace("-", "")].every((ch) => BACKUP_CODE_ALPHABET.includes(ch))).toBe(true);
    }
  });

  it("stores a salted hash, never the code", async () => {
    const [code] = generateBackupCodes(1);
    const a = await hashBackupCode(code);
    const b = await hashBackupCode(code);
    expect(a).not.toContain(code.replace("-", ""));
    expect(a).not.toBe(b);
    expect(await backupCodeMatches(code, a)).toBe(true);
    expect(await backupCodeMatches(code.toLowerCase().replace("-", " "), a)).toBe(true);
  });

  it("rejects other codes and malformed stored values", async () => {
    const [one, two] = generateBackupCodes(2);
    const stored = await hashBackupCode(one);
    expect(await backupCodeMatches(two, stored)).toBe(false);
    expect(await backupCodeMatches(one, "plain-text")).toBe(false);
  });

  it("finds which unused code matched", async () => {
    const codes = generateBackupCodes(3);
    const rows = await Promise.all(codes.map(async (c, i) => ({ id: `r${i}`, code_hash: await hashBackupCode(c) })));
    expect(await findMatchingCode(codes[2], rows)).toBe("r2");
    expect(await findMatchingCode(generateBackupCodes(1)[0], rows)).toBeNull();
  });
});
