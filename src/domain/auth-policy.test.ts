import { describe, expect, it } from "vitest";
import {
  INACTIVITY_LIMIT_MS,
  isWorkEmail,
  parseEmailDomains,
  attemptsWarning,
  codesWarning,
  canAccess,
  homeFor,
  isInactive,
  isSixDigitCode,
  normaliseBackupCode,
  passwordIsAcceptable,
  passwordRules,
} from "./auth-policy";

describe("roles", () => {
  it("Staff Admins reach everything", () => {
    for (const area of ["dashboard", "trips", "retention", "activity", "settings"] as const) expect(canAccess("staff_admin", area)).toBe(true);
  });

  it("Staff work with travel data but not admin areas", () => {
    expect(canAccess("staff", "dashboard")).toBe(true);
    expect(canAccess("staff", "trips")).toBe(true);
    expect(canAccess("staff", "retention")).toBe(false);
    expect(canAccess("staff", "activity")).toBe(false);
  });

  it("IT never reaches passenger, document or trip screens", () => {
    for (const area of ["dashboard", "trips", "accounts", "documents", "reminders", "imports", "retention"] as const) expect(canAccess("it", area)).toBe(false);
    expect(canAccess("it", "activity")).toBe(true);
    expect(homeFor("it")).toBe("/no-access");
  });
});

describe("passwords", () => {
  const name = "Ama Ofori";
  const failing = (pw: string) => passwordRules(pw, name).filter((r) => !r.met).map((r) => r.id);

  it("accepts a password meeting every rule", () => {
    expect(passwordIsAcceptable("Travel#2027desk", name)).toBe(true);
  });

  it("names each missing rule", () => {
    expect(failing("short1!")).toEqual(["length"]);
    expect(failing("12345678!")).toEqual(["letter"]);
    expect(failing("Password!")).toEqual(["number"]);
    expect(failing("Password12")).toEqual(["special"]);
  });

  it("rejects passwords containing a name part of 3+ letters, ignoring case", () => {
    expect(failing("ofori#2027X")).toEqual(["name"]);
    expect(failing("xAMAx#2027")).toEqual(["name"]);
  });

  it("an empty password does not count as meeting the name rule", () => {
    expect(failing("")).toContain("name");
  });

  it("rejects very long input", () => {
    expect(passwordIsAcceptable("Aa1!".repeat(40), name)).toBe(false);
  });
});

describe("lockout wording", () => {
  it("warns only before the last attempt", () => {
    expect(attemptsWarning(1)).toMatch(/After 1 more incorrect attempt, the account is locked for 10 minutes/);
    expect(attemptsWarning(3)).toBeUndefined();
  });

  it("warns before the last wrong authenticator or backup code", () => {
    expect(codesWarning(1)).toMatch(/After 1 more incorrect code, codes are blocked for 10 minutes/);
    expect(codesWarning(2)).toBeUndefined();
  });
});

describe("inactivity", () => {
  const now = 1_000_000_000_000;
  it("allows activity within 30 minutes", () => {
    expect(isInactive(String(now - INACTIVITY_LIMIT_MS + 1000), now)).toBe(false);
  });
  it("times out after 30 minutes", () => {
    expect(isInactive(String(now - INACTIVITY_LIMIT_MS - 1), now)).toBe(true);
  });
  it("treats a missing or forged stamp as timed out", () => {
    expect(isInactive(undefined, now)).toBe(true);
    expect(isInactive("abc", now)).toBe(true);
    expect(isInactive("-5", now)).toBe(true);
  });
});

describe("codes", () => {
  it("authenticator codes are exactly 6 digits", () => {
    expect(isSixDigitCode("123456")).toBe(true);
    expect(isSixDigitCode("12345")).toBe(false);
    expect(isSixDigitCode("12345a")).toBe(false);
  });

  it("backup codes accept spaces, lower case and missing dash", () => {
    expect(normaliseBackupCode("4kt9 qw2m")).toBe("4KT9-QW2M");
    expect(normaliseBackupCode("4KT9QW2M")).toBe("4KT9-QW2M");
  });

  it("backup codes reject confusable or wrong-length input", () => {
    expect(normaliseBackupCode("4KT0-QW2M")).toBeNull(); // 0 is not in the alphabet
    expect(normaliseBackupCode("4KT9-QW2")).toBeNull();
  });
});

describe("work email domains", () => {
  const domains = parseEmailDomains(" Company.example , @partner.example,, ");

  it("reads a comma-separated list, ignoring case, spaces, a leading @ and blanks", () => {
    expect(domains).toEqual(["company.example", "partner.example"]);
    expect(parseEmailDomains(undefined)).toEqual([]);
  });

  it("accepts addresses on an allowed domain, in any case", () => {
    expect(isWorkEmail("ama@company.example", domains)).toBe(true);
    expect(isWorkEmail("Kofi@PARTNER.example", domains)).toBe(true);
  });

  it("refuses other domains, sub-domains and look-alikes", () => {
    expect(isWorkEmail("ama@gmail.example", domains)).toBe(false);
    expect(isWorkEmail("ama@mail.company.example", domains)).toBe(false);
    expect(isWorkEmail("ama@company.example.evil.example", domains)).toBe(false);
    expect(isWorkEmail("company.example@evil.example", domains)).toBe(false);
    expect(isWorkEmail("no-at-sign", domains)).toBe(false);
  });

  it("refuses everyone when no domains are set", () => {
    expect(isWorkEmail("ama@company.example", [])).toBe(false);
  });
});
