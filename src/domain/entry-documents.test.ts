import { describe, expect, it } from "vitest";
import { entryLabel, entryStatus, isValidEntryNumber, tidyCountry, tidyEntryNumber, type EntryDocument } from "./entry-documents";

const today = new Date("2026-12-25T00:00:00Z");
const visa = (id: string, country: string, expiresOn: string): EntryDocument => ({ id, passengerId: "p1", kind: "visa", country, expiresOn });
const permit = (id: string, expiresOn: string, permitType: "work" | "residence" = "work"): EntryDocument => ({ id, passengerId: "p1", kind: "permit", permitType, expiresOn });

describe("visa and permit status", () => {
  it("is valid, expiring within 3 months, or expired", () => {
    const at = (d: string) => entryStatus(visa("a", "Ghana", d), [], today);
    expect(at("2027-06-01")).toBe("valid");
    expect(at("2027-03-25")).toBe("valid");
    expect(at("2027-03-24")).toBe("expiring_soon");
    expect(at("2026-12-25")).toBe("expiring_soon");
    expect(at("2026-12-24")).toBe("expired");
  });

  it("an old one is replaced by a renewal for the same country or type only", () => {
    const old = visa("a", "Ghana", "2026-12-01");
    const all = [old, visa("b", "ghana", "2028-01-01"), visa("c", "France", "2026-12-01"), permit("d", "2026-12-01"), permit("e", "2028-01-01", "residence")];
    expect(entryStatus(all[0], all, today)).toBe("replaced");
    expect(entryStatus(all[1], all, today)).toBe("valid");
    expect(entryStatus(all[2], all, today)).toBe("expired");
    expect(entryStatus(all[3], all, today)).toBe("expired");
  });

  it("never replaces across people, and keeps one of two identical entries", () => {
    const a = visa("a", "Ghana", "2026-12-01");
    expect(entryStatus(a, [a, { ...visa("b", "Ghana", "2028-01-01"), passengerId: "p2" }], today)).toBe("expired");
    const twins = [visa("a", "Ghana", "2028-01-01"), visa("b", "Ghana", "2028-01-01")];
    expect(twins.map((t) => entryStatus(t, twins, today))).toEqual(["replaced", "valid"]);
  });
});

describe("details", () => {
  it("labels and tidies", () => {
    expect(entryLabel(visa("a", "Ghana", "2028-01-01"))).toBe("Visa, Ghana");
    expect(entryLabel(permit("a", "2028-01-01"))).toBe("Work permit");
    expect(tidyCountry("  united   KINGDOM ")).toBe("United Kingdom");
    expect(tidyCountry("côte d'ivoire")).toBe("Côte D'Ivoire");
    expect(tidyEntryNumber("wp 12/ab")).toBe("WP12/AB");
    expect(isValidEntryNumber("WP12/AB")).toBe(true);
    expect(isValidEntryNumber("A;")).toBe(false);
  });
});
