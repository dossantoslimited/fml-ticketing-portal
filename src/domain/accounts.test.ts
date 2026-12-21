import { describe, expect, it } from "vitest";
import {
  documentSummary,
  findSimilarClient,
  isDocumentIssue,
  isValidBirthDate,
  isValidEmail,
  isValidPhone,
  normaliseClientName,
  primaryDocument,
  tidyPhone,
} from "./accounts";
import type { TravelDocument } from "./types";

// A fixed "today" so the tests never depend on the real date.
const TODAY = new Date("2026-12-21T00:00:00Z");

// A verified passport that expires on the given date, with overrides.
const doc = (over: Partial<TravelDocument> = {}): TravelDocument => ({
  id: "d1",
  passengerId: "p1",
  type: "passport",
  expiresOn: "2030-01-01",
  verification: "verified",
  uploadedAt: "2026-01-01T09:00:00Z",
  verifiedAt: "2026-01-01T10:00:00Z",
  ...over,
});

describe("client names", () => {
  it("ignores case, punctuation and words like Ltd", () => {
    expect(normaliseClientName("Kente Capital Partners Ltd.")).toBe("kentecapitalpartners");
    expect(normaliseClientName("KENTE capital-partners")).toBe("kentecapitalpartners");
  });

  const clients = [{ id: "1", name: "Coastline Mining Services" }, { id: "2", name: "Akwaaba Logistics" }];

  it("finds a client that is already registered under a similar name", () => {
    expect(findSimilarClient("coastline mining", clients)?.id).toBe("1");
    expect(findSimilarClient("Akwaaba Logistics Limited", clients)?.id).toBe("2");
  });

  it("does not warn for short entries or different names", () => {
    expect(findSimilarClient("Ak", clients)).toBeUndefined();
    expect(findSimilarClient("Volta Basin Energy", clients)).toBeUndefined();
  });
});

describe("contact details", () => {
  it("accepts normal email addresses and refuses broken ones", () => {
    expect(isValidEmail("ama.ofori@company.example")).toBe(true);
    expect(isValidEmail("ama.ofori@company")).toBe(false);
    expect(isValidEmail("ama ofori@company.example")).toBe(false);
  });

  it("accepts phone numbers with or without the country code", () => {
    expect(isValidPhone("+233 24 410 2271")).toBe(true);
    expect(isValidPhone("0244102271")).toBe(true);
    expect(isValidPhone("+233 24")).toBe(false);
    expect(isValidPhone("call me")).toBe(false);
  });

  it("tidies repeated spaces in phone numbers", () => {
    expect(tidyPhone("  +233  24   410 2271 ")).toBe("+233 24 410 2271");
  });
});

describe("dates of birth", () => {
  it("accepts real past dates", () => {
    expect(isValidBirthDate("1988-07-19", TODAY)).toBe(true);
  });

  it("refuses future dates, impossible dates and other formats", () => {
    expect(isValidBirthDate("2027-01-01", TODAY)).toBe(false);
    expect(isValidBirthDate("1988-02-30", TODAY)).toBe(false);
    expect(isValidBirthDate("19/07/1988", TODAY)).toBe(false);
    expect(isValidBirthDate("1899-12-31", TODAY)).toBe(false);
  });
});

describe("primary document", () => {
  it("prefers a verified document over a newer unverified one", () => {
    const verified = doc({ id: "old" });
    const unverified = doc({ id: "new", verification: "unverified", uploadedAt: "2026-06-01T09:00:00Z" });
    expect(primaryDocument([unverified, verified])?.id).toBe("old");
  });

  it("prefers a passport over a Ghana Card, and newer over older", () => {
    const card = doc({ id: "card", type: "ghana_card", uploadedAt: "2026-09-01T09:00:00Z" });
    const older = doc({ id: "older" });
    const newer = doc({ id: "newer", uploadedAt: "2026-03-01T09:00:00Z" });
    expect(primaryDocument([card, older, newer])?.id).toBe("newer");
  });

  it("ignores rejected documents", () => {
    expect(primaryDocument([doc({ verification: "rejected" })])).toBeUndefined();
  });

  it("summarises the document and its status, or reports it missing", () => {
    expect(documentSummary([doc({ expiresOn: "2027-03-01" })], TODAY)).toEqual({ label: "Passport", expiresOn: "2027-03-01", status: "expiring_soon" });
    expect(documentSummary([], TODAY)).toEqual({ status: "missing" });
  });

  it("counts expired, expiring and missing documents as issues", () => {
    expect(isDocumentIssue("expired")).toBe(true);
    expect(isDocumentIssue("missing")).toBe(true);
    expect(isDocumentIssue("valid")).toBe(false);
    expect(isDocumentIssue("not_verified")).toBe(false);
  });
});
