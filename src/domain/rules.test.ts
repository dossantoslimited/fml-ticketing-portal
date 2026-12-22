import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, rulesProblems, soonMonths } from "./rules";

describe("agency rules", () => {
  it("accepts the defaults", () => {
    expect(rulesProblems(DEFAULT_RULES)).toEqual({});
  });

  it("keeps numbers within their limits", () => {
    const p = rulesProblems({ ...DEFAULT_RULES, idleMinutes: 90, maxAttempts: 2, passportMinMonths: 6.5 });
    expect(p.idleMinutes).toMatch(/between 5 and 60/);
    expect(p.maxAttempts).toMatch(/between 3 and 10/);
    expect(p.passportMinMonths).toBeDefined();
  });

  it("needs at least one warning band each", () => {
    expect(rulesProblems({ ...DEFAULT_RULES, ghanaBands: [] }).ghanaBands).toBe("Select at least one.");
    expect(rulesProblems({ ...DEFAULT_RULES, passportBands: [2] }).passportBands).toBe("Select at least one.");
  });

  it("treats the widest band as expiring soon", () => {
    expect(soonMonths(DEFAULT_RULES, "passport")).toBe(9);
    expect(soonMonths(DEFAULT_RULES, "ghana_card")).toBe(3);
  });
});
